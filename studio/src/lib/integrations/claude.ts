import "server-only";
// Claude API adapter used by the AI-enhanced agents.
// - Structured outputs (Zod) so agent output is schema-checked before it is stored.
// - Server-side refusal fallbacks (fallbacks: "default").
// - Every call passes the budget gate first and is recorded in api_usage with its cost.
// - All external content is fenced as untrusted data (see security/untrusted.ts).
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { assertBudget, recordUsage } from "../services";
import { UNTRUSTED_RULES } from "../security/untrusted";
import { take } from "../ratelimit";

export const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";
type Effort = "low" | "medium" | "high" | "xhigh" | "max";

// USD per million tokens — update when pricing changes.
const PRICING: Record<string, { in: number; out: number }> = {
  "claude-opus-5-5": { in: 4, out: 20 },
  "claude-sonnet-5-5": { in: 2, out: 10 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
  "claude-fable-5-2": { in: 8, out: 40 },
};
const WEB_SEARCH_USD = 0.01;

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ maxRetries: 2 }));

function cost(model: string, inTok: number, outTok: number, searches = 0) {
  const p = PRICING[model] ?? PRICING["claude-opus-5-5"];
  return (inTok * p.in + outTok * p.out) / 1_000_000 + searches * WEB_SEARCH_USD;
}

export interface AiUsage {
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
}

export const GUARDRAILS = `
Operating rules (non-negotiable):
- Use only facts present in the provided data. Never invent companies, people, email addresses, funding events, budgets, clients, testimonials, results or statistics.
- If something is not in the data, say it is unknown. Label inferences as interpretations.
- Funding targets (crowdfunding goals, Reg A/Reg CF offering maximums) are not money raised.
- Never promise outcomes, guaranteed views, or revenue to a prospect.
- ${UNTRUSTED_RULES}`;

const FALLBACK = { betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[], fallbacks: "default" as const };

export class AiRefusalError extends Error {}

export async function structured<S extends z.ZodType>(opts: {
  agentId: string;
  system: string;
  prompt: string;
  schema: S;
  effort?: Effort;
  maxTokens?: number;
}): Promise<{ data: z.infer<S>; usage: AiUsage }> {
  await assertBudget(opts.agentId, 0.05);
  await take("anthropic");
  const res = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 12000,
    system: `${opts.system}\n${GUARDRAILS}`,
    messages: [{ role: "user", content: opts.prompt }],
    output_config: { effort: opts.effort ?? "low", format: betaZodOutputFormat(opts.schema) },
    ...FALLBACK,
  });
  const usage = { tokensIn: res.usage.input_tokens, tokensOut: res.usage.output_tokens, costUsd: cost(MODEL, res.usage.input_tokens, res.usage.output_tokens) };
  await recordUsage({ provider: "anthropic", agentId: opts.agentId, units: usage.tokensIn + usage.tokensOut, costUsd: usage.costUsd, cached: false, detail: `${res.model} structured` });
  if (res.stop_reason === "refusal") throw new AiRefusalError(`Model declined: ${res.stop_details?.explanation ?? "policy"}`);
  if (res.stop_reason === "max_tokens") throw new Error("Model output was truncated");
  if (!res.parsed_output) throw new Error("Model output did not match the schema");
  return { data: res.parsed_output as z.infer<S>, usage };
}

/**
 * Web research with Anthropic's server-side web search tool (fallback when Brave is not configured).
 * Returns only the URLs the search tool actually returned, so callers can reject unsourced claims.
 */
export async function webSearchViaClaude(agentId: string, query: string, maxUses = 3): Promise<{ title: string; url: string; description: string }[]> {
  await assertBudget(agentId, 0.05);
  await take("anthropic");
  const res = await anthropic().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system: `Run web searches for the query and reply "done". ${UNTRUSTED_RULES}`,
    messages: [{ role: "user", content: `Search the web for: ${query}` }],
    tools: [{ type: "web_search_20260318", name: "web_search", max_uses: maxUses }],
    output_config: { effort: "low" },
    ...FALLBACK,
  });
  const out: { title: string; url: string; description: string }[] = [];
  for (const block of res.content) {
    if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
      for (const r of block.content) if (r.type === "web_search_result") out.push({ title: r.title, url: r.url, description: (r as { page_age?: string }).page_age ? `Published ${(r as { page_age?: string }).page_age}` : "" });
    }
  }
  const searches = res.usage.server_tool_use?.web_search_requests ?? 0;
  await recordUsage({ provider: "anthropic", agentId, units: searches, costUsd: cost(MODEL, res.usage.input_tokens, res.usage.output_tokens, searches), cached: false, detail: `web_search: ${query.slice(0, 80)}` });
  return out;
}
