import "server-only";
import { db } from "@/lib/db";
import type { PricingInputs } from "@/lib/engine/bid-pricing";
import { COMPLIANCE, GROK_SUPPLIERS, type ComplianceClass } from "./beaumont";
import SEED_SUPPLIERS from "./beaumont-suppliers.json";

import { STAGES, SUPPLIER_STATUSES, type SupplierStatus } from "./stages";
export { STAGES, SUPPLIER_STATUSES, type SupplierStatus };

export interface MissionQuote {
  id: string; clin: string; unitCost: number; unitBasis: string; deliveryIncluded: boolean;
  receivedAt: string; validUntil?: string; documentRef: string; written: boolean; note?: string;
}
export interface MissionSupplier {
  id: string; name: string; type?: string; website?: string; address?: string; city?: string; state?: string;
  lat?: number | null; lng?: number | null; phone?: string; email?: string; contact?: string;
  fit?: string; kosherCert?: string | null; notes?: string; sources: string[];
  status: SupplierStatus; statusEvidence?: string; origin: string; verifiedAt?: string;
  quotes: MissionQuote[]; rfqApprovalId?: string;
}
export interface Activity { at: string; actor: string; action: string; detail?: string; sources?: string[] }
export interface StageEvent { stage: string; at: string; actor: string; evidence: string; impact?: string }
export interface MissionState {
  id: string;
  suppliers: MissionSupplier[];
  compliance: Record<string, { status: ComplianceClass; evidence?: string; at: string }>;
  pricing?: PricingInputs & { savedAt: string };
  stages: StageEvent[];
  activity: Activity[];
  research: { id: string; at: string; source: string; claims: number; suppliers: number }[];
  coQuestionsApprovalId?: string;
}

const docId = (id: string) => `mission:${id}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

interface SeedSupplier { name: string; type?: string; website?: string | null; address?: string | null; city?: string | null; state?: string | null; lat?: number | null; lng?: number | null; phone?: string | null; email?: string | null; contactPerson?: string | null; products?: string[]; fit?: { rolls?: string; kosherParveWheat?: string }; kosherCert?: string | null; notes?: string | null; sources?: string[]; verifiedAt?: string }

/** The state as first created: what was actually done on 2026-12-12, nothing more. */
function initial(id: string): MissionState {
  const at = "2026-12-12T04:20:00Z";
  const fromGrok: MissionSupplier[] = GROK_SUPPLIERS.map((s) => ({
    id: slug(s.name), name: s.name, address: "address" in s ? s.address : undefined, city: s.city, state: s.state, phone: s.phone, contact: s.contact,
    fit: s.fit, notes: "note" in s ? s.note : undefined, sources: [s.source], status: "discovered", origin: "GrokBot report (imported, unverified)", quotes: [],
  }));
  const seen = new Set(fromGrok.map((s) => s.id));
  const fromResearch: MissionSupplier[] = (SEED_SUPPLIERS as SeedSupplier[]).flatMap((s) => {
    const sid = slug(s.name);
    if (seen.has(sid)) return [];
    seen.add(sid);
    const fit = s.fit ? `Rolls: ${s.fit.rolls ?? "unknown"} · Kosher parve wheat: ${s.fit.kosherParveWheat ?? "unknown"}` : undefined;
    return [{
      id: sid, name: s.name, type: s.type, website: s.website ?? undefined, address: s.address ?? undefined, city: s.city ?? undefined, state: s.state ?? undefined,
      lat: s.lat ?? null, lng: s.lng ?? null, phone: s.phone ?? undefined, email: s.email ?? undefined, contact: s.contactPerson ?? undefined,
      fit, kosherCert: s.kosherCert ?? null, notes: s.notes ?? undefined, sources: s.sources ?? [], status: "discovered" as const,
      origin: "Supplier discovery research (public web pages, 2026-12-12)", verifiedAt: s.verifiedAt, quotes: [],
    }];
  });
  return {
    id,
    suppliers: [...fromGrok, ...fromResearch],
    compliance: {},
    stages: [
      { stage: "Opportunity discovered", at, actor: "Contract Radar", evidence: "SAM.gov notice 40e11cf604e74eaaaf8a9cf9fcdb3d31 (posted 2026-12-10), active" },
      { stage: "Initial qualification", at, actor: "Chief Intelligence Officer", evidence: "Everyday supply (PSC 8920 bread), no clearance, open RFQ; owner named it the first live mission" },
      { stage: "Solicitation downloaded", at, actor: "Procurement Compliance Officer", evidence: "BRQ_15B50227Q00000017.pdf, 31 pages, retrieved from SAM.gov" },
      { stage: "Incumbent research", at, actor: "Incumbent Intelligence", evidence: "11 prior awards verified on USAspending by award ID" },
      { stage: "Supplier discovery", at, actor: "Supplier Discovery", evidence: `${fromGrok.length + fromResearch.length} suppliers discovered from the GrokBot report and public web research` },
    ],
    activity: [
      { at, actor: "Contract Radar", action: "Verified the notice on SAM.gov", detail: "FY27 Q2 Bread, Combined Synopsis/Solicitation, due 2026-12-15 10:00 CT, NAICS 311812, PSC 8920, active", sources: ["https://sam.gov/opp/40e11cf604e74eaaaf8a9cf9fcdb3d31/view"] },
      { at, actor: "Procurement Compliance Officer", action: "Downloaded and read the 31-page solicitation", detail: "Extracted 3 line items and 19 requirements. Found a set-aside conflict: PDF marks Small Business and incorporates 52.219-6 and 52.219-33; SAM.gov listing says no set-aside." },
      { at, actor: "Contract Radar", action: "Checked for amendments", detail: "None on SAM.gov at 2026-12-12 04:14 UTC" },
      { at, actor: "Incumbent Intelligence", action: "Imported the GrokBot research report", detail: "10 claims recorded: 3 verified, 1 conflicting, 6 unverified", sources: ["https://fcc-beaumont-bread-contract-bakery-ok7v.pages.grok.bot/"] },
      { at, actor: "Incumbent Intelligence", action: "Verified 11 prior awards on USAspending", detail: "All award IDs, recipients and amounts in the GrokBot report match", sources: ["https://api.usaspending.gov/api/v2/search/spending_by_award/"] },
      { at, actor: "Supplier Discovery", action: "Recorded discovered suppliers", detail: `${fromGrok.length} from the GrokBot report, ${fromResearch.length} from public web research. None contacted.` },
    ],
    research: [{ id: "grok-beaumont-incumbents-001", at, source: "GrokBot report", claims: 10, suppliers: fromGrok.length }],
  };
}

export async function getMission(id: string): Promise<MissionState> {
  const cur = await db.get<MissionState>("settings", docId(id));
  if (cur) return cur;
  const s = initial(id);
  await db.upsert("settings", { ...s, id: docId(id) });
  return s;
}

export async function saveMission(s: MissionState): Promise<MissionState> {
  await db.upsert("settings", { ...s, id: docId(s.id) });
  return s;
}

export function complianceView(s: MissionState) {
  return COMPLIANCE.map((r) => {
    const o = s.compliance[r.id];
    return { ...r, status: o?.status ?? r.status, evidenceNote: o?.evidence, updatedAt: o?.at };
  });
}

export function nowIso() { return new Date().toISOString(); }
export { slug };
