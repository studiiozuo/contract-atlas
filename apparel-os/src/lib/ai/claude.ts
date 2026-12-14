import "server-only";
// Claude API wrapper for runtime agents.
// - Structured outputs (Zod) so agent output is validated before it is stored.
// - Server-side refusal fallbacks (fallbacks: "default").
// - Every call returns usage + estimated cost so budgets can be enforced and expenses recorded.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

// Estimated USD per million tokens by model family, used for budget enforcement before the invoice arrives.
// Check https://platform.claude.com/docs/en/about-claude/pricing and override with AI_PRICE_IN / AI_PRICE_OUT.
const FAMILY_PRICING: Record<string, { in: number; out: number }> = {
  opus: { in: 4, out: 20 },
  sonnet: { in: 2, out: 10 },
  haiku: { in: 0.1, out: 0.5 },
  fable: { in: 8, out: 40 },
};
const WEB_SEARCH_USD = 0.01;

export interface AiUsage { inputTokens: number; outputTokens: number; webSearches: number; costUsd: number; model: string }

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}
let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ maxRetries: 3 }));
const cost = (model: string, i: number, o: number, s = 0) => {
  const fam = Object.keys(FAMILY_PRICING).find((f) => model.includes(f)) ?? "opus";
  const p = { in: Number(process.env.AI_PRICE_IN) || FAMILY_PRICING[fam].in, out: Number(process.env.AI_PRICE_OUT) || FAMILY_PRICING[fam].out };
  return (i * p.in + o * p.out) / 1_000_000 + s * WEB_SEARCH_USD;
};

/**
 * The runtime model: ANTHROPIC_MODEL when set, otherwise the newest Opus model the Models API lists for this key
 * (the list is ordered newest first). Resolved once per process; no model ID is hard-coded.
 */
let resolving: Promise<string> | null = null;
export function runtimeModel(): Promise<string> {
  if (process.env.ANTHROPIC_MODEL) return Promise.resolve(process.env.ANTHROPIC_MODEL);
  resolving ??= (async () => {
    for await (const m of anthropic().models.list({ limit: 100 })) if (m.id.includes("opus")) return m.id;
    throw new Error("No Opus model is available to this API key — set ANTHROPIC_MODEL");
  })().catch((e) => {
    resolving = null;
    throw e;
  });
  return resolving;
}
export class AiRefusalError extends Error {}
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[], fallbacks: "default" as const };

export async function structured<S extends z.ZodType>(opts: { system: string; prompt: string; schema: S; effort?: Effort; maxTokens?: number }): Promise<{ data: z.infer<S>; usage: AiUsage }> {
  const model = await runtimeModel();
  const res = await anthropic().beta.messages.parse({
    model,
    max_tokens: opts.maxTokens ?? 16000,
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
    output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
    ...FALLBACK,
  });
  const usage: AiUsage = { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens, webSearches: 0, costUsd: cost(res.model, res.usage.input_tokens, res.usage.output_tokens), model: res.model };
  if (res.stop_reason === "refusal") throw new AiRefusalError(`Model declined: ${res.stop_details?.explanation ?? "policy"}`);
  if (res.stop_reason === "max_tokens") throw new Error("Model output was truncated (max_tokens)");
  if (!res.parsed_output) throw new Error("Model output did not match the schema");
  return { data: res.parsed_output as z.infer<S>, usage };
}

export interface ResearchResult { text: string; sources: { url: string; title: string }[]; usage: AiUsage }

/** Web research via Anthropic's server-side web search. Returns only URLs the search tool actually returned. */
export async function webResearch(opts: { system: string; prompt: string; maxSearches?: number; effort?: Effort }): Promise<ResearchResult> {
  const tool: Anthropic.Beta.BetaToolUnion = { type: "web_search_20260318", name: "web_search", max_uses: opts.maxSearches ?? 5 };
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: opts.prompt }];
  const sources = new Map<string, string>();
  const requested = await runtimeModel();
  let text = "", inTok = 0, outTok = 0, searches = 0, model = requested;
  for (let turn = 0; turn < 4; turn++) {
    const res = await anthropic().beta.messages.create({ model: requested, max_tokens: 16000, system: opts.system, messages, tools: [tool], output_config: { effort: opts.effort ?? "medium" }, ...FALLBACK });
    model = res.model;
    inTok += res.usage.input_tokens;
    outTok += res.usage.output_tokens;
    searches += res.usage.server_tool_use?.web_search_requests ?? 0;
    for (const b of res.content) {
      if (b.type === "text") text += b.text;
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content) if (r.type === "web_search_result") sources.set(r.url, r.title);
    }
    if (res.stop_reason === "refusal") throw new AiRefusalError("Model declined the research request");
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
  }
  return { text, sources: [...sources].map(([url, title]) => ({ url, title })), usage: { inputTokens: inTok, outputTokens: outTok, webSearches: searches, costUsd: cost(model, inTok, outTok, searches), model } };
}

export const GUARDRAILS = `
Operating rules (non-negotiable):
- Create only ORIGINAL work. Never reference, imitate or name brands, logos, trademarks, sports leagues/teams, universities, celebrities, existing characters (including anime/comic characters) or copyrighted slogans.
- Never invent facts, sales numbers, supplier specs, product IDs, URLs, reviews or testimonials. If information is missing, say so.
- Keep customer data private; never include personal details in content.
- Label assumptions as assumptions.`;

/** Credential check without spending tokens: lists models. */
export async function pingAnthropic(): Promise<{ ok: boolean; detail: string }> {
  if (!aiConfigured()) return { ok: false, detail: "ANTHROPIC_API_KEY is not set" };
  try {
    return { ok: true, detail: `Authenticated · runtime model ${await runtimeModel()}${process.env.ANTHROPIC_MODEL ? " (ANTHROPIC_MODEL)" : " (newest Opus listed)"}` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}
