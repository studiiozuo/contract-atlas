import "server-only";
import { db } from "./db";
import { one } from "./view";
import type { BuyingSignal, Company, Contact, FundingEvent } from "./types";

export interface LeadFilter {
  q: string; country: string; state: string; city: string; industry: string; minScore: string; funding: string; intent: string; minValue: string; contact: string; stage: string; sort: string;
}
export const FILTER_KEYS: (keyof LeadFilter)[] = ["q", "country", "state", "city", "industry", "minScore", "funding", "intent", "minValue", "contact", "stage", "sort"];

export function readFilter(sp: Record<string, string | string[] | undefined>): LeadFilter {
  const f = {} as LeadFilter;
  for (const k of FILTER_KEYS) f[k] = one(sp[k]).slice(0, 120);
  return f;
}

export interface LeadRow extends Company {
  fundingRaisedUsd?: number;
  hasOfferingTarget: boolean;
  verifiedContacts: number;
  signals: { confirmed: number; speculative: number };
}

/** Loads companies with the facts the filters need, then applies the filter. */
export async function filteredLeads(f: LeadFilter, includeDemo: boolean): Promise<{ rows: LeadRow[]; all: Company[] }> {
  const [companies, funding, contacts, signals] = await Promise.all([
    db.list<Company>("companies"), db.list<FundingEvent>("funding_events"), db.list<Contact>("contacts"), db.list<BuyingSignal>("buying_signals"),
  ]);
  const all = includeDemo ? companies : companies.filter((c) => !c.demo);
  const fBy = group(funding);
  const cBy = group(contacts);
  const sBy = group(signals);
  const rows: LeadRow[] = all.map((c) => {
    const fs = fBy.get(c.id) ?? [];
    const raised = fs.filter((e) => e.kind === "raised" && e.amountUsd);
    return {
      ...c,
      fundingRaisedUsd: raised.length ? raised.reduce((s, e) => s + (e.amountUsd ?? 0), 0) : undefined,
      hasOfferingTarget: fs.some((e) => e.kind === "offering_target"),
      verifiedContacts: (cBy.get(c.id) ?? []).filter((x) => x.verification === "verified").length,
      signals: {
        confirmed: (sBy.get(c.id) ?? []).filter((s) => s.classification === "confirmed").length,
        speculative: (sBy.get(c.id) ?? []).filter((s) => s.classification === "speculative").length,
      },
    };
  });
  const lc = (s?: string) => (s ?? "").toLowerCase();
  const out = rows.filter((r) => {
    if (f.q && !lc(`${r.name} ${r.domain} ${r.description ?? ""} ${r.industry}`).includes(lc(f.q))) return false;
    if (f.country && lc(r.country) !== lc(f.country)) return false;
    if (f.state && lc(r.state) !== lc(f.state)) return false;
    if (f.city && !lc(r.city).includes(lc(f.city))) return false;
    if (f.industry && r.industry !== f.industry) return false;
    if (f.minScore && (r.score ?? -1) < Number(f.minScore)) return false;
    if (f.minValue && (r.estimatedValueUsd ?? 0) < Number(f.minValue)) return false;
    if (f.funding === "raised" && !r.fundingRaisedUsd) return false;
    if (f.funding === "any" && !r.fundingRaisedUsd && !r.hasOfferingTarget && !(fBy.get(r.id)?.length)) return false;
    if (f.funding === "none" && fBy.get(r.id)?.length) return false;
    if (f.intent === "confirmed" && !r.signals.confirmed) return false;
    if (f.intent === "any" && !r.signals.confirmed && !r.signals.speculative) return false;
    if (f.contact === "verified" && !r.verifiedContacts) return false;
    if (f.contact === "none" && r.verifiedContacts) return false;
    if (f.stage && r.stage !== f.stage) return false;
    return true;
  });
  const sorters: Record<string, (a: LeadRow, b: LeadRow) => number> = {
    score: (a, b) => (b.score ?? -1) - (a.score ?? -1),
    value: (a, b) => (b.estimatedValueUsd ?? 0) - (a.estimatedValueUsd ?? 0),
    newest: (a, b) => b.discoveredAt.localeCompare(a.discoveredAt),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  out.sort(sorters[f.sort] ?? sorters.score);
  return { rows: out, all };
}

function group<T extends { companyId?: string }>(xs: T[]) {
  const m = new Map<string, T[]>();
  for (const x of xs) if (x.companyId) m.set(x.companyId, [...(m.get(x.companyId) ?? []), x]);
  return m;
}
