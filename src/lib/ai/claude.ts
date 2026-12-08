import "server-only";
// Claude API wrapper used by every AI agent.
// - Structured outputs (Zod schemas) so agent output is machine-checked before it is stored.
// - Server-side refusal fallbacks enabled (fallbacks: "default").
// - Usage + cost returned for every call so the agent runner can enforce budgets.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { take } from "../ratelimit";

export const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";
type Effort = "low" | "medium" | "high" | "xhigh" | "max";

// USD per million tokens. Update when pricing changes (https://platform.claude.com/docs/en/about-claude/pricing).
const PRICING: Record<string, { in: number; out: number }> = {
  "claude-opus-5-5": { in: 4, out: 20 },
  "claude-sonnet-5-5": { in: 2, out: 10 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
  "claude-fable-5-2": { in: 8, out: 40 },
};
const WEB_SEARCH_USD_PER_SEARCH = 0.01;

export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
  webSearches: number;
  costUsd: number;
  model: string;
}

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic({ maxRetries: 3 });
  return client;
}

function cost(model: string, input: number, output: number, searches = 0) {
  const p = PRICING[model] ?? PRICING["claude-opus-5-5"];
  return (input * p.in + output * p.out) / 1_000_000 + searches * WEB_SEARCH_USD_PER_SEARCH;
}

export class AiRefusalError extends Error {}

const FALLBACK = {
  betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[],
  fallbacks: "default" as const,
};

/** One structured call: returns schema-validated data plus usage. */
export async function structured<S extends z.ZodType>(opts: {
  system: string;
  prompt: string;
  schema: S;
  effort?: Effort;
  maxTokens?: number;
}): Promise<{ data: z.infer<S>; usage: AiUsage }> {
  await take("anthropic");
  const res = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    system: opts.system,
    messages: [{ role: "user", content: opts.prompt }],
    output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
    ...FALLBACK,
  });
  const usage: AiUsage = {
    inputTokens: res.usage.input_tokens,
    outputTokens: res.usage.output_tokens,
    webSearches: 0,
    costUsd: cost(MODEL, res.usage.input_tokens, res.usage.output_tokens),
    model: res.model,
  };
  if (res.stop_reason === "refusal") throw new AiRefusalError(`Model declined: ${res.stop_details?.explanation ?? "policy"}`);
  if (res.stop_reason === "max_tokens") throw new Error("Model output was truncated (max_tokens)");
  if (!res.parsed_output) throw new Error("Model output did not match the schema");
  return { data: res.parsed_output as z.infer<S>, usage };
}

export interface ResearchResult {
  text: string;
  sources: { url: string; title: string }[];
  usage: AiUsage;
}

/**
 * Web research with Anthropic's server-side web search tool. Returns the model's notes plus the
 * exact URLs the search tool returned, so later steps can reject any claim whose URL was not
 * actually retrieved (source verification).
 */
export async function webResearch(opts: { system: string; prompt: string; maxSearches?: number; allowedDomains?: string[]; effort?: Effort }): Promise<ResearchResult> {
  const tool: Anthropic.Beta.BetaToolUnion = {
    type: "web_search_20260318",
    name: "web_search",
    max_uses: opts.maxSearches ?? 5,
    ...(opts.allowedDomains?.length ? { allowed_domains: opts.allowedDomains } : {}),
  };
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: opts.prompt }];
  const sources = new Map<string, string>();
  let text = "";
  let inTok = 0;
  let outTok = 0;
  let searches = 0;
  let model = MODEL;
  for (let turn = 0; turn < 4; turn++) {
    await take("anthropic");
    const res = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: opts.system,
      messages,
      tools: [tool],
      output_config: { effort: opts.effort ?? "medium" },
      ...FALLBACK,
    });
    model = res.model;
    inTok += res.usage.input_tokens;
    outTok += res.usage.output_tokens;
    searches += res.usage.server_tool_use?.web_search_requests ?? 0;
    for (const block of res.content) {
      if (block.type === "text") text += block.text;
      if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
        for (const r of block.content) if (r.type === "web_search_result") sources.set(r.url, r.title);
      }
    }
    if (res.stop_reason === "refusal") throw new AiRefusalError("Model declined the research request");
    if (res.stop_reason !== "pause_turn") break;
    // server tool loop paused: send the assistant turn back to let it continue
    messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
  }
  return {
    text,
    sources: [...sources].map(([url, title]) => ({ url, title })),
    usage: { inputTokens: inTok, outputTokens: outTok, webSearches: searches, costUsd: cost(MODEL, inTok, outTok, searches), model },
  };
}

export function addUsage(a: AiUsage | null, b: AiUsage): AiUsage {
  if (!a) return b;
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    webSearches: a.webSearches + b.webSearches,
    costUsd: a.costUsd + b.costUsd,
    model: b.model,
  };
}

/** Shared guardrails appended to every agent system prompt. */
export const GUARDRAILS = `
Operating rules (non-negotiable):
- Use only the facts provided or retrieved. Never invent solicitation numbers, values, deadlines, certifications, past performance, employees, capabilities, testimonials or contacts.
- Label anything inferred as an assumption and anything forward-looking as a prediction.
- A supplier portal or vendor program is not an open contract. Historical awards are not open solicitations.
- If information is missing, say so explicitly in the missing-information fields instead of guessing.
- Do not process classified, export-controlled (ITAR/CUI) or weapons-related technical data.
- Never recommend collusion, bid rigging, sharing of non-public pricing, or contacting evaluators outside official channels.`;
