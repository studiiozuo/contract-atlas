import "server-only";
// USAspending.gov adapter (public, no key). Docs: https://api.usaspending.gov/docs/endpoints
// USAspending is HISTORICAL award/spending data. It is never used as evidence that a solicitation is open.
import type { AwardRecord } from "../types";
import { take } from "../ratelimit";

const BASE = process.env.USASPENDING_API_BASE ?? "https://api.usaspending.gov/api/v2";
export const CONTRACT_AWARD_TYPES = ["A", "B", "C", "D"]; // BPA call, purchase order, delivery order, definitive contract

async function post<T>(path: string, body: unknown): Promise<T> {
  await take("usaspending.gov");
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`USAspending ${path} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

export interface SpendingFilters {
  naics?: string[];
  startDate: string; // YYYY-MM-DD
  endDate: string;
  agencyName?: string; // toptier awarding agency name
  keywords?: string[];
  state?: string;
}

function filters(f: SpendingFilters) {
  const out: Record<string, unknown> = {
    award_type_codes: CONTRACT_AWARD_TYPES,
    time_period: [{ start_date: f.startDate, end_date: f.endDate }],
  };
  if (f.naics?.length) out.naics_codes = f.naics;
  if (f.agencyName) out.agencies = [{ type: "awarding", tier: "toptier", name: f.agencyName }];
  if (f.keywords?.length) out.keywords = f.keywords;
  if (f.state) out.place_of_performance_locations = [{ country: "USA", state: f.state }];
  return out;
}

type AwardRow = Record<string, unknown> & { generated_internal_id?: string };

export async function searchAwards(f: SpendingFilters, limit = 50, sort: "Award Amount" | "Start Date" = "Award Amount"): Promise<AwardRecord[]> {
  const json = await post<{ results: AwardRow[] }>("/search/spending_by_award/", {
    filters: filters(f),
    fields: ["Award ID", "Recipient Name", "Award Amount", "Awarding Agency", "Awarding Sub Agency", "Start Date", "End Date", "Description", "NAICS"],
    limit: Math.min(limit, 100),
    page: 1,
    sort,
    order: "desc",
  });
  const now = new Date().toISOString();
  return (json.results ?? []).map((r) => {
    const naics = r["NAICS"] as { code?: string } | string | undefined;
    const gid = String(r.generated_internal_id ?? r["Award ID"]);
    return {
      id: `usa-${gid}`,
      awardId: String(r["Award ID"] ?? gid),
      recipient: String(r["Recipient Name"] ?? "Unknown"),
      amount: Number(r["Award Amount"] ?? 0),
      agency: String(r["Awarding Agency"] ?? ""),
      subAgency: r["Awarding Sub Agency"] ? String(r["Awarding Sub Agency"]) : undefined,
      naics: typeof naics === "string" ? naics : naics?.code ?? f.naics?.[0],
      startDate: r["Start Date"] ? String(r["Start Date"]) : undefined,
      endDate: r["End Date"] ? String(r["End Date"]) : undefined,
      description: r["Description"] ? String(r["Description"]) : undefined,
      sourceUrl: `https://www.usaspending.gov/award/${encodeURIComponent(gid)}`,
      fetchedAt: now,
    };
  });
}

export async function spendingByCategory(category: "awarding_agency" | "recipient" | "naics" | "state_territory", f: SpendingFilters, limit = 10) {
  const json = await post<{ results: { name?: string; code?: string; amount: number }[] }>(`/search/spending_by_category/${category}/`, {
    filters: filters(f),
    limit,
    page: 1,
  });
  return (json.results ?? []).map((r) => ({ name: r.name ?? r.code ?? "Unknown", code: r.code, amount: r.amount }));
}

export async function spendingOverTime(f: SpendingFilters) {
  const json = await post<{ results: { time_period: { fiscal_year: string | number }; aggregated_amount: number }[] }>("/search/spending_over_time/", {
    group: "fiscal_year",
    filters: filters(f),
  });
  return (json.results ?? []).map((r) => ({ fiscalYear: String(r.time_period.fiscal_year), amount: r.aggregated_amount }));
}

/**
 * Renewal-window PREDICTIONS from historical awards: awards whose period of performance ends within
 * `monthsAhead`. These are predictions only — a recompete may not happen, or may be consolidated.
 */
export function predictRenewals(awards: AwardRecord[], monthsAhead = 18, now = new Date()) {
  const horizon = new Date(now);
  horizon.setMonth(horizon.getMonth() + monthsAhead);
  return awards
    .filter((a) => a.endDate && new Date(a.endDate) > now && new Date(a.endDate) <= horizon)
    .map((a) => ({ award: a, expectedWindowStart: a.endDate!, isPrediction: true as const }));
}
