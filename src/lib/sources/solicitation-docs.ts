import "server-only";
// Reads a notice's attached documents from SAM.gov and saves the bid instructions found in them.
// One saved document per notice ("sol-guide:<noticeId>"), so each solicitation is downloaded once
// unless the founder asks to read it again (for example after an amendment).
import { db } from "../db";
import { buildGuide, type GuideDoc, type NoticeFacts, type SolicitationGuide } from "../solicitation-guide";
import { readFeed } from "./feed";
import { getSamNotice, samConfigured, type SamNotice } from "./sam";
import { readAttachment } from "./attachments";

const MAX_DOCS = 8;
/** Text kept for the AI step-writer; a long solicitation is cut here. */
const MAX_TEXT = 240_000;

export interface AiStep { title: string; instruction: string; doc: string; page?: number; quote: string }
export interface SolicitationRecord {
  id: string;
  noticeId: string;
  notice: NoticeFacts;
  fetchedAt: string;
  docs: { name: string; url: string; kind: GuideDoc["kind"]; pages: number; scanned?: boolean; error?: string }[];
  guide: SolicitationGuide;
  /** Page text per document, used to check AI quotes word for word. */
  text: { name: string; pages: string[] }[];
  ai?: { at: string; runId: string; model?: string; steps: AiStep[]; dropped: number; notInDocuments: string[] };
}

export const NOTICE_ID = /^[0-9a-f]{32}$/i;
const docId = (noticeId: string) => `sol-guide:${noticeId.toLowerCase()}`;

/** Accepts a bare notice ID or any SAM.gov link that contains one. */
export function noticeIdFrom(input: string): string | null {
  const m = input.trim().match(/(?:^|\/opp\/|noticeid=)([0-9a-f]{32})(?:$|[/?&#])/i) ?? input.trim().match(/^([0-9a-f]{32})$/i);
  return m ? m[1].toLowerCase() : null;
}

export async function getSolicitation(noticeId: string): Promise<SolicitationRecord | null> {
  return db.get<SolicitationRecord>("settings", docId(noticeId));
}

function factsOf(n: SamNotice): NoticeFacts {
  return {
    title: n.title,
    solNumber: n.solicitationNumber,
    setAside: n.typeOfSetAsideDescription ?? null,
    deadline: n.responseDeadLine ?? null,
    contacts: (n.pointOfContact ?? []).map((c) => ({ name: c.fullName ?? undefined, email: c.email ?? undefined, phone: c.phone ?? undefined })),
    url: `https://sam.gov/opp/${n.noticeId}/view`,
  };
}

/** The notice from the stored feed when it already carries attachment links; otherwise one SAM.gov request. */
async function noticeWithLinks(noticeId: string): Promise<SamNotice> {
  const feed = await readFeed();
  const stored = feed.notices.find((n) => n.noticeId.toLowerCase() === noticeId);
  if (stored?.resourceLinks?.length) return stored;
  if (!samConfigured()) {
    if (stored) return stored;
    throw new Error("SAM_GOV_API_KEY is not set, so the notice can't be looked up.");
  }
  try {
    const n = await getSamNotice(noticeId);
    if (n) return n;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/429|rate limit/i.test(msg)) throw new Error("Today's SAM.gov request limit is used up, so the attachment list can't be fetched. Try after midnight UTC, or open the notice on SAM.gov.");
    throw new Error(`SAM.gov lookup failed: ${msg.slice(0, 200)}`);
  }
  if (stored) return stored;
  throw new Error("No SAM.gov notice has that ID (searched the last 12 months).");
}

export async function readSolicitation(noticeId: string): Promise<SolicitationRecord> {
  const n = await noticeWithLinks(noticeId);
  const links = (n.resourceLinks ?? []).slice(0, MAX_DOCS);
  const docs: GuideDoc[] = [];
  // A few at a time: some notices carry several large files.
  for (let i = 0; i < links.length; i += 3) {
    docs.push(...(await Promise.all(links.slice(i, i + 3).map((u, j) => readAttachment(u, i + j)))));
  }
  const notice = factsOf(n);
  const guide = buildGuide(docs, notice);
  let budget = MAX_TEXT;
  const text = docs.map((d) => {
    const pages: string[] = [];
    for (const p of d.pages) {
      if (budget <= 0) break;
      pages.push(p.slice(0, budget));
      budget -= p.length;
    }
    return { name: d.name, pages };
  });
  const rec: SolicitationRecord = {
    id: docId(noticeId),
    noticeId,
    notice,
    fetchedAt: new Date().toISOString(),
    docs: docs.map((d) => ({ name: d.name, url: d.url, kind: d.kind, pages: d.pages.length, scanned: d.scanned, error: d.error })),
    guide,
    text,
  };
  await db.upsert("settings", rec);
  return rec;
}

export async function saveSolicitation(rec: SolicitationRecord) {
  await db.upsert("settings", rec);
}
