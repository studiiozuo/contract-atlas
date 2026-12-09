import "server-only";
// Values stated in a notice's own text, looked up on request (one SAM.gov request per notice) and saved,
// so the same notice is never fetched twice. A result of "none" means the text states no dollar value.
import { db } from "../db";
import { statedValueIn, type StatedValue } from "../feed-view";
import { fetchSamDescriptionStatus } from "./sam";

type Saved = (StatedValue & { at: string }) | { none: true; at: string };
interface Doc { id: "notice-values"; byId: Record<string, Saved> }

export async function readNoticeValues(): Promise<Record<string, Saved>> {
  return (await db.get<Doc>("settings", "notice-values"))?.byId ?? {};
}

export async function lookUpNoticeValue(noticeId: string, descUrl: string): Promise<Saved> {
  const doc = (await db.get<Doc>("settings", "notice-values")) ?? { id: "notice-values", byId: {} };
  if (doc.byId[noticeId]) return doc.byId[noticeId];
  const r = await fetchSamDescriptionStatus(descUrl);
  if (!r.ok)
    throw new Error(
      r.status === 429 ? "Today's SAM.gov request limit is used up. Try after it resets, or open the notice on SAM.gov."
      : r.status === 0 ? "SAM_GOV_API_KEY is not set."
      : `SAM.gov didn't return the notice text (HTTP ${r.status}). Try later, or open the notice on SAM.gov.`,
    );
  const found = statedValueIn(r.text);
  const saved: Saved = found ? { ...found, at: new Date().toISOString() } : { none: true, at: new Date().toISOString() };
  doc.byId[noticeId] = saved;
  await db.upsert("settings", doc);
  return saved;
}
