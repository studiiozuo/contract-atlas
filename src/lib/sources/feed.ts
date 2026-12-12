import "server-only";
// One shared, cached copy of everything recently posted on SAM.gov.
//
// Why: SAM.gov public API keys have a small daily request allowance (basic accounts: a handful of
// requests per day). Fetching per NAICS code or per page view would use it up within minutes.
// Instead, the newest notices are fetched in 1–2 requests at most every FEED_TTL_HOURS and stored,
// one document per posting day, keeping the last 7 days. The Live Feed page and both scouts filter
// that stored copy, which costs no further requests.
import { db } from "../db";
import { searchSam, samConfigured, type SamNotice } from "./sam";

/** Status of the shared feed (one small document). Notices live in one document per posting day. */
export interface FeedMeta {
  id: "sam-feed";
  fetchedAt?: string;
  error?: string;
  errorAt?: string;
  requestsToday?: { date: string; count: number };
  /** Posting days held, newest first (YYYY-MM-DD). */
  days?: string[];
  /** SAM.gov's reported total for the last refresh window, when more than was fetched. */
  lastTotal?: number;
  lastFetched?: number;
  /** 1 once stored notices include contacts; older caches are refetched for the whole week once. */
  contactsV?: number;
}
interface FeedDay { id: string; date: string; notices: SamNotice[] }
export interface FeedCache extends Omit<FeedMeta, "id"> { notices: SamNotice[]; windowFrom?: string }

const TTL_H = () => Number(process.env.FEED_TTL_HOURS ?? 8);
const PAGES = () => Math.max(1, Math.min(5, Number(process.env.FEED_MAX_PAGES ?? 2)));
export const FEED_KEEP_DAYS = 7;
const MIN_MANUAL_MIN = 20;
const dayId = (d: string) => `sam-feed-${d}`;
const dayOf = (n: SamNotice) => (n.postedDate ?? "").slice(0, 10);

/** Keep only the fields the app uses, so the stored documents stay small. */
function slim(n: SamNotice): SamNotice {
  return {
    noticeId: n.noticeId,
    title: n.title,
    solicitationNumber: n.solicitationNumber,
    fullParentPathName: n.fullParentPathName,
    postedDate: n.postedDate,
    type: n.type,
    baseType: n.baseType,
    active: n.active,
    responseDeadLine: n.responseDeadLine,
    naicsCode: n.naicsCode,
    classificationCode: n.classificationCode,
    typeOfSetAside: n.typeOfSetAside,
    typeOfSetAsideDescription: n.typeOfSetAsideDescription,
    description: n.description,
    uiLink: n.uiLink,
    resourceLinks: n.resourceLinks?.length ? n.resourceLinks : undefined,
    placeOfPerformance: n.placeOfPerformance,
    award: n.award,
    pointOfContact: n.pointOfContact?.map((c) => ({ type: c.type, fullName: c.fullName, title: c.title, email: c.email, phone: c.phone })),
  };
}

async function writeDays(byDay: Map<string, SamNotice[]>) {
  for (const [d, list] of byDay) {
    const old = await db.get<FeedDay>("settings", dayId(d));
    const merged = new Map((old?.notices ?? []).map((n) => [n.noticeId, n]));
    for (const n of list) merged.set(n.noticeId, n);
    await db.upsert("settings", { id: dayId(d), date: d, notices: [...merged.values()] } satisfies FeedDay);
  }
}
function groupByDay(list: SamNotice[]) {
  const byDay = new Map<string, SamNotice[]>();
  for (const n of list) {
    const d = dayOf(n);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) byDay.set(d, [...(byDay.get(d) ?? []), n]);
  }
  return byDay;
}

export async function readMeta(): Promise<FeedMeta> {
  const m = await db.get<FeedMeta & { notices?: SamNotice[] }>("settings", "sam-feed");
  if (!m) return { id: "sam-feed" };
  if (m.notices) {
    // Older versions kept all notices inside this document: move them into per-day documents once.
    const { notices, ...meta } = m;
    const byDay = groupByDay(notices);
    await writeDays(byDay);
    const next: FeedMeta = { ...meta, days: [...new Set([...(meta.days ?? []), ...byDay.keys()])].sort().reverse() };
    await db.upsert("settings", next);
    return next;
  }
  return m;
}

/** Every stored notice (up to 7 posting days), newest first, de-duplicated. */
export async function readFeed(meta?: FeedMeta): Promise<FeedCache> {
  const m = meta ?? (await readMeta());
  const days = m.days ?? [];
  const docs = await Promise.all(days.map((d) => db.get<FeedDay>("settings", dayId(d))));
  const seen = new Set<string>();
  const notices: SamNotice[] = [];
  for (const doc of docs)
    for (const n of doc?.notices ?? []) {
      if (seen.has(n.noticeId)) continue;
      seen.add(n.noticeId);
      notices.push(n);
    }
  notices.sort((a, b) => (b.postedDate ?? "").localeCompare(a.postedDate ?? ""));
  const { id: _id, ...rest } = m;
  return { ...rest, notices, windowFrom: days.length ? days[days.length - 1] : undefined };
}

export function feedAgeMinutes(f: { fetchedAt?: string }) {
  return f.fetchedAt ? (Date.now() - new Date(f.fetchedAt).getTime()) / 60_000 : Infinity;
}

/**
 * Refresh the stored feed from SAM.gov when it is older than the TTL (or when `force` is set and the
 * last refresh is over 20 minutes old): fetch notices posted yesterday and today (1–2 requests),
 * merge them into the per-day documents and drop days older than 7 days.
 * A failed refresh keeps what is stored and records the error for display.
 */
export async function refreshSamFeed(opts: { force?: boolean } = {}): Promise<FeedMeta> {
  const cur = await readMeta();
  const age = feedAgeMinutes(cur);
  const due = age > TTL_H() * 60 || (opts.force && age > MIN_MANUAL_MIN);
  if (!due) return cur;
  if (!samConfigured()) return { ...cur, error: "SAM_GOV_API_KEY is not set", errorAt: new Date().toISOString() };

  const to = new Date();
  // Normally only since yesterday (SAM.gov filters by calendar date). Once, refetch the whole week so
  // notices stored before contacts were kept get them (newest first, up to the page limit).
  const backfill = cur.contactsV !== 1;
  const from = new Date(Date.now() - (backfill ? FEED_KEEP_DAYS : 1) * 86_400_000);
  const today = to.toISOString().slice(0, 10);
  let count = cur.requestsToday?.date === today ? cur.requestsToday.count : 0;
  const fetched: SamNotice[] = [];
  let total = 0;
  try {
    for (let page = 0; page < PAGES(); page++) {
      count++;
      const r = await searchSam({ postedFrom: from, postedTo: to, ptype: "o,k", limit: 1000, offset: page }); // SAM.gov treats offset as a page number, not a record count
      total = r.total;
      fetched.push(...r.notices.map(slim));
      if (fetched.length >= total || r.notices.length < 1000) break;
    }
  } catch (e) {
    const next: FeedMeta = { ...cur, error: e instanceof Error ? e.message : String(e), errorAt: new Date().toISOString(), requestsToday: { date: today, count } };
    await db.upsert("settings", next);
    return next;
  }

  const byDay = groupByDay(fetched);
  await writeDays(byDay);
  const cutoff = new Date(Date.now() - FEED_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  const all = [...new Set([...(cur.days ?? []), ...byDay.keys()])].sort().reverse();
  const keep = all.filter((d) => d > cutoff);
  for (const d of all.filter((d) => d <= cutoff)) await db.remove("settings", dayId(d));
  const next: FeedMeta = { id: "sam-feed", fetchedAt: new Date().toISOString(), days: keep, lastTotal: total, lastFetched: fetched.length, requestsToday: { date: today, count }, contactsV: 1 };
  await db.upsert("settings", next);
  return next;
}

/** Refresh if due, then return every stored notice. */
export async function getSamFeed(opts: { force?: boolean } = {}): Promise<FeedCache> {
  return readFeed(await refreshSamFeed(opts));
}

/** Plain-language reading of a SAM.gov error for the founder. */
export function explainSamError(err: string): string {
  if (/not set/i.test(err)) return "No SAM.gov API key is configured. Add SAM_GOV_API_KEY in Vercel → Settings → Environment Variables, then redeploy.";
  if (/429|rate limit|throttl|exceed/i.test(err)) return "Your SAM.gov API key has used up today's request allowance. Basic keys allow only a few requests a day; it resets at midnight UTC. The feed shows the last successful copy until then. Linking your SAM.gov account to a registered entity raises the limit.";
  if (/401|403|api_key|unauthori|forbidden|invalid/i.test(err)) return "SAM.gov rejected the API key. Check that SAM_GOV_API_KEY in Vercel is the current key from sam.gov → Account Details (keys expire every 90 days), then redeploy.";
  return "SAM.gov returned an error. The feed shows the last successful copy; try Refresh later.";
}

/**
 * Why a notice fits the company profile: NAICS match (a profile code of 2–6 digits matches any notice
 * code that starts with it) or a capability phrase found in the title. Empty array = no match.
 */
export function profileMatch(n: Pick<SamNotice, "naicsCode" | "title">, naicsCodes: string[], capabilities: string[]): string[] {
  const why: string[] = [];
  const code = n.naicsCode ?? "";
  const hit = naicsCodes.find((c) => c && code.startsWith(c));
  if (hit) why.push(`NAICS ${code}`);
  const t = ` ${(n.title ?? "").toLowerCase()} `;
  for (const cap of capabilities) {
    const c = cap.trim().toLowerCase();
    if (c.length >= 3 && t.includes(c)) {
      why.push(`“${cap.trim()}”`);
      break;
    }
  }
  return why;
}
