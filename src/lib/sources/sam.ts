import "server-only";
// SAM.gov Contract Opportunities adapter (Get Opportunities Public API v2).
// Docs: https://open.gsa.gov/api/get-opportunities-public-api/
// Requires a free SAM.gov public API key (SAM_GOV_API_KEY). Rate limits depend on the key's role
// (non-federal personal keys are limited to a small number of requests per day), so the scout
// pages conservatively and the limiter in src/lib/ratelimit.ts guards every call.
import type { NoticeType, Opportunity } from "../types";
import { defaultFinancialInputs } from "../engine/financial";
import { screenRestricted } from "./restricted";
import { take } from "../ratelimit";

const BASE = process.env.SAM_GOV_API_BASE ?? "https://api.sam.gov/opportunities/v2/search";

export interface SamSearchParams {
  postedFrom: Date;
  postedTo: Date;
  naics?: string;
  /** p=presolicitation, o=solicitation, k=combined synopsis/solicitation, r=sources sought, s=special notice */
  ptype?: string;
  setAside?: string;
  state?: string;
  title?: string;
  limit?: number;
  /** Page number (0, 1, 2…), not a record count: SAM.gov returns page `offset` of size `limit`. */
  offset?: number;
  noticeId?: string;
}

export interface SamNotice {
  noticeId: string;
  title: string;
  solicitationNumber?: string;
  fullParentPathName?: string;
  postedDate?: string;
  type?: string;
  baseType?: string;
  active?: string;
  archiveDate?: string;
  responseDeadLine?: string | null;
  naicsCode?: string;
  classificationCode?: string;
  typeOfSetAside?: string | null;
  typeOfSetAsideDescription?: string | null;
  description?: string;
  uiLink?: string;
  resourceLinks?: string[] | null;
  placeOfPerformance?: { city?: { name?: string }; state?: { code?: string; name?: string }; country?: { code?: string } } | null;
  award?: { amount?: string | number; awardee?: { name?: string } } | null;
  pointOfContact?: { type?: string; fullName?: string | null; title?: string | null; email?: string | null; phone?: string | null }[] | null;
}

const fmt = (d: Date) => `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;

export function samConfigured() {
  return Boolean(process.env.SAM_GOV_API_KEY);
}

export async function searchSam(p: SamSearchParams): Promise<{ total: number; notices: SamNotice[] }> {
  const key = process.env.SAM_GOV_API_KEY;
  if (!key) throw new Error("SAM_GOV_API_KEY is not set");
  await take("sam.gov");
  const qs = new URLSearchParams({
    api_key: key,
    postedFrom: fmt(p.postedFrom),
    postedTo: fmt(p.postedTo),
    limit: String(Math.min(p.limit ?? 100, 1000)),
    offset: String(p.offset ?? 0),
  });
  if (p.naics) qs.set("ncode", p.naics);
  if (p.ptype) qs.set("ptype", p.ptype);
  if (p.setAside) qs.set("typeOfSetAside", p.setAside);
  if (p.state) qs.set("state", p.state);
  if (p.title) qs.set("title", p.title);
  if (p.noticeId) qs.set("noticeid", p.noticeId);
  const res = await fetch(`${BASE}?${qs}`, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (res.status === 429) throw new Error("SAM.gov rate limit reached for this API key");
  if (!res.ok) throw new Error(`SAM.gov ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { totalRecords?: number; opportunitiesData?: SamNotice[] };
  return { total: json.totalRecords ?? 0, notices: json.opportunitiesData ?? [] };
}

/** One notice by its ID (one SAM.gov request). SAM.gov limits a search to a one-year posting window. */
export async function getSamNotice(noticeId: string): Promise<SamNotice | null> {
  const r = await searchSam({ postedFrom: new Date(Date.now() - 364 * 86_400_000), postedTo: new Date(), noticeId, limit: 1 });
  return r.notices.find((n) => n.noticeId === noticeId) ?? null;
}

/** The description field is a URL to a separate endpoint that also needs the API key. */
export async function fetchSamDescription(descriptionUrl: string): Promise<string | null> {
  const r = await fetchSamDescriptionStatus(descriptionUrl);
  return r.ok ? r.text : null;
}

/** Same, but says why it failed (429 = the key's daily SAM.gov request limit is used up). */
export async function fetchSamDescriptionStatus(descriptionUrl: string): Promise<{ ok: true; text: string } | { ok: false; status: number }> {
  const key = process.env.SAM_GOV_API_KEY;
  if (!key || !descriptionUrl.startsWith("https://api.sam.gov/")) return { ok: false, status: 0 };
  await take("sam.gov");
  const u = new URL(descriptionUrl);
  u.searchParams.set("api_key", key);
  const res = await fetch(u, { cache: "no-store" });
  if (!res.ok) return { ok: false, status: res.status };
  const j = (await res.json().catch(() => null)) as { description?: string } | null;
  return { ok: true, text: j?.description ? stripHtml(j.description) : "" };
}

export function stripHtml(s: string) {
  return s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

function noticeType(t?: string): NoticeType {
  const s = (t ?? "").toLowerCase();
  if (s.includes("combined")) return "combined_synopsis";
  if (s.includes("presolicitation")) return "presolicitation";
  if (s.includes("sources sought")) return "sources_sought";
  if (s.includes("special notice")) return "special_notice";
  if (s.includes("award")) return "award_notice";
  if (s.includes("solicitation")) return "solicitation";
  return "other";
}

const DEFENSE_MARKERS = ["DEPT OF DEFENSE", "DEPARTMENT OF DEFENSE", "DEPT OF THE ARMY", "DEPT OF THE NAVY", "DEPT OF THE AIR FORCE", "DEFENSE LOGISTICS AGENCY", "DEFENSE INFORMATION SYSTEMS AGENCY"];
function branchOf(path: string): string | undefined {
  const p = path.toUpperCase();
  if (p.includes("ARMY")) return "Army";
  if (p.includes("NAVY")) return p.includes("MARINE") ? "Marine Corps" : "Navy";
  if (p.includes("MARINE")) return "Marine Corps";
  if (p.includes("SPACE FORCE")) return "Space Force";
  if (p.includes("AIR FORCE")) return "Air Force";
  if (p.includes("DEFENSE LOGISTICS")) return "DLA";
  if (p.includes("DEFENSE INFORMATION SYSTEMS")) return "DISA";
  if (p.includes("DEFENSE")) return "DoD (other)";
  return undefined;
}

export function isDefense(path?: string) {
  const p = (path ?? "").toUpperCase();
  return DEFENSE_MARKERS.some((m) => p.includes(m));
}

/** Normalize a SAM.gov notice into an Opportunity. Never invents a value: unknowns stay undefined. */
export function normalizeSamNotice(n: SamNotice, discoveredBy: string, now = new Date()): Opportunity {
  const path = n.fullParentPathName ?? "";
  const parts = path.split(".").map((s) => s.trim()).filter(Boolean);
  const defense = isDefense(path);
  const type = noticeType(n.type ?? n.baseType);
  const deadline = n.responseDeadLine ?? undefined;
  const active = (n.active ?? "").toLowerCase() === "yes";
  const isOpenType = type === "solicitation" || type === "combined_synopsis";
  const open = active && (!deadline || new Date(deadline) > now);
  const restricted = screenRestricted(`${n.title} ${n.classificationCode ?? ""}`);
  const nowIso = now.toISOString();
  return {
    id: `sam-${n.noticeId}`,
    title: n.title,
    solicitationNumber: n.solicitationNumber,
    buyer: parts[0] ?? "Federal agency",
    subAgency: parts.slice(1).join(" / ") || undefined,
    buyerType: defense ? "defense" : "federal",
    militaryBranch: defense ? branchOf(path) : undefined,
    placeOfPerformance: [n.placeOfPerformance?.city?.name, n.placeOfPerformance?.state?.code].filter(Boolean).join(", ") || undefined,
    state: n.placeOfPerformance?.state?.code,
    category: n.classificationCode ? `PSC ${n.classificationCode}` : "Uncategorized",
    naics: n.naicsCode,
    psc: n.classificationCode,
    setAside: n.typeOfSetAside ?? undefined,
    noticeType: type,
    // Only active solicitations with a future deadline count as verified open opportunities.
    verificationClass: isOpenType && open ? "verified_open" : "prospect_lead",
    // An active flag with a passed response deadline still means responses are closed.
    status: open ? "open" : "closed",
    postedDate: n.postedDate,
    deadline,
    description: n.description && !n.description.startsWith("http") ? stripHtml(n.description) : "",
    source: "sam.gov",
    sourceUrl: `https://sam.gov/opp/${n.noticeId}/view`, // public page; uiLink is the signed-in workspace view
    lastVerifiedAt: nowIso,
    discoveredAt: nowIso,
    discoveredBy,
    publishedValue: undefined,
    financial: defaultFinancialInputs(),
    signals: { competition: "unknown", restricted: restricted.restricted, restrictedReason: restricted.reason },
    requirements: [],
    documents: [
      ...(n.description?.startsWith("http")
        ? [{ id: `${n.noticeId}-desc`, name: "Notice description (SAM.gov)", url: n.description, kind: "solicitation" as const, addedAt: nowIso }]
        : []),
      ...(n.resourceLinks ?? []).map((url, i) => ({ id: `${n.noticeId}-doc${i}`, name: `Attachment ${i + 1}`, url, kind: "attachment" as const, addedAt: nowIso })),
    ],
    tasks: [],
    audit: [{ at: nowIso, actor: discoveredBy, action: "discovered", detail: "Imported from SAM.gov Contract Opportunities API" }],
  } satisfies Opportunity;
}
