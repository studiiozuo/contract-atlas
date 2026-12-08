import "server-only";
// Typical federal contract size per NAICS code (Department of Defense and all agencies separately), from USAspending award history (public, no key, no quota).
//
// SAM.gov notices almost never state a dollar value. To give the sales team a sense of scale, the feed
// shows the median of recent federal contract awards in the same NAICS code. This is labelled everywhere
// as a typical past award for the category, never as the value of the notice itself.
import { db } from "../db";
import { searchAwards } from "./usaspending";

export interface Benchmark { median: number; p25: number; p75: number; n: number; at: string }
export type BenchScope = "dod" | "all";
const docId = (scope: BenchScope) => (scope === "dod" ? "value-benchmarks-dod" : "value-benchmarks-all");
interface BenchDoc { id: string; byNaics: Record<string, Benchmark | { none: true; at: string }> }

const MAX_AGE_MS = 14 * 86_400_000;
const FAIL_RETRY_MS = 86_400_000;

export async function readBenchmarks(scope: BenchScope): Promise<Record<string, Benchmark>> {
  const doc = await db.get<BenchDoc>("settings", docId(scope));
  const out: Record<string, Benchmark> = {};
  for (const [k, v] of Object.entries(doc?.byNaics ?? {})) if (!("none" in v)) out[k] = v;
  return out;
}

function quantile(sorted: number[], q: number) {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/**
 * Fetch benchmarks for codes that are missing or stale, most important first, until `budgetMs` runs out.
 * One USAspending request per code (last 12 months, up to 100 most recent awards over $2,500).
 */
export async function fillBenchmarks(codes: string[], budgetMs: number, scope: BenchScope): Promise<number> {
  const started = Date.now();
  const doc = (await db.get<BenchDoc>("settings", docId(scope))) ?? { id: docId(scope), byNaics: {} };
  const now = Date.now();
  const todo = [...new Set(codes.filter((c) => /^\d{6}$/.test(c)))].filter((c) => {
    const v = doc.byNaics[c];
    if (!v) return true;
    return now - new Date(v.at).getTime() > ("none" in v ? FAIL_RETRY_MS : MAX_AGE_MS);
  });
  if (!todo.length) return 0;
  const end = new Date();
  const start = new Date(now - 365 * 86_400_000);
  let done = 0;
  const worker = async () => {
    while (todo.length && Date.now() - started < budgetMs) {
      const code = todo.shift()!;
      try {
        const rows = await searchAwards({ naics: [code], agencyName: scope === "dod" ? "Department of Defense" : undefined, startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10) }, 100, "Start Date");
        const amounts = rows.map((r) => r.amount).filter((a) => a >= 2_500).sort((a, b) => a - b);
        doc.byNaics[code] = amounts.length >= 5
          ? { median: Math.round(quantile(amounts, 0.5)), p25: Math.round(quantile(amounts, 0.25)), p75: Math.round(quantile(amounts, 0.75)), n: amounts.length, at: new Date().toISOString() }
          : { none: true, at: new Date().toISOString() };
        done++;
      } catch {
        // USAspending unavailable: leave the code for the next attempt.
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  if (done) await db.upsert("settings", doc);
  return done;
}
