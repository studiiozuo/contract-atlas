import "server-only";
// Search adapter. Provider order: Brave Search API (BRAVE_API_KEY) → Anthropic web search
// (ANTHROPIC_API_KEY) → none. Results are cached in `search_cache` to avoid paying twice for the
// same query, and every paid query is recorded in api_usage.
import { createHash } from "node:crypto";
import { db, nowIso } from "../db";
import type { SearchCacheRow } from "../types";
import { assertBudget, getSettings, recordUsage } from "../services";
import { aiConfigured, webSearchViaClaude } from "./claude";
import { take } from "../ratelimit";
import { cleanText, safeUrl } from "../security/untrusted";

export type SearchResult = SearchCacheRow["results"][number];
export const braveConfigured = () => Boolean(process.env.BRAVE_API_KEY);
export function searchProvider(): "brave" | "anthropic" | null {
  if (braveConfigured()) return "brave";
  if (aiConfigured() && process.env.DISABLE_CLAUDE_SEARCH !== "1") return "anthropic";
  return null;
}
// Brave's paid tiers bill per 1,000 requests; set BRAVE_USD_PER_QUERY to match your plan (0 on a free plan).
const BRAVE_USD = Number(process.env.BRAVE_USD_PER_QUERY ?? 0.005);

export async function search(agentId: string, query: string, opts: { count?: number; country?: string; freshness?: "pd" | "pw" | "pm" | "py"; news?: boolean } = {}): Promise<{ results: SearchResult[]; cached: boolean; provider: string }> {
  const provider = searchProvider();
  if (!provider) throw new Error("No search provider configured (set BRAVE_API_KEY or ANTHROPIC_API_KEY)");
  const q = query.trim().slice(0, 380);
  const key = createHash("sha256").update(`${provider}|${opts.news ? "news" : "web"}|${opts.country ?? ""}|${opts.freshness ?? ""}|${q}`).digest("hex").slice(0, 32);
  const settings = await getSettings();
  const hit = await db.get<SearchCacheRow>("search_cache", key);
  if (hit && Date.now() - new Date(hit.fetchedAt).getTime() < settings.searchCacheHours * 3_600_000) {
    await recordUsage({ provider: provider === "brave" ? "brave" : "anthropic", agentId, units: 1, costUsd: 0, cached: true, detail: `cache hit: ${q.slice(0, 80)}` });
    return { results: hit.results, cached: true, provider };
  }
  let results: SearchResult[];
  if (provider === "brave") {
    await assertBudget(agentId, BRAVE_USD);
    await take("brave");
    const url = new URL(`https://api.search.brave.com/res/v1/${opts.news ? "news" : "web"}/search`);
    url.searchParams.set("q", q);
    url.searchParams.set("count", String(Math.min(opts.count ?? 20, 20)));
    if (opts.country) url.searchParams.set("country", opts.country);
    if (opts.freshness) url.searchParams.set("freshness", opts.freshness);
    const res = await fetch(url, {
      headers: { Accept: "application/json", "X-Subscription-Token": process.env.BRAVE_API_KEY! },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429) throw new Error("Brave Search rate limit reached — try later");
    if (!res.ok) throw new Error(`Brave Search error ${res.status}`);
    const json = (await res.json()) as { web?: { results?: unknown[] }; results?: unknown[] };
    const raw = (opts.news ? json.results : json.web?.results) ?? [];
    results = raw
      .map((r) => r as { title?: string; url?: string; description?: string; age?: string })
      .map((r) => ({ title: cleanText(r.title, 200), url: safeUrl(r.url) ?? "", description: cleanText(r.description, 500), age: r.age }))
      .filter((r) => r.url);
    await recordUsage({ provider: "brave", agentId, units: 1, costUsd: BRAVE_USD, cached: false, detail: q.slice(0, 120) });
  } else {
    results = (await webSearchViaClaude(agentId, q)).map((r) => ({ ...r, title: cleanText(r.title, 200) }));
  }
  await db.upsert<SearchCacheRow>("search_cache", { id: key, provider, query: q, results, fetchedAt: nowIso() });
  return { results, cached: false, provider };
}
