import "server-only";
// Claude adapter for production agents (NOT MCP — MCP tools are development-time only).
// - Off unless ANTHROPIC_API_KEY is set AND paid services are authorized within budget.
// - Model routing: "simple" (classification/extraction) → Haiku; "complex" (judgement) → Opus.
// - Structured outputs validated by zod; untrusted content is fenced and labelled as data.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { assertCanSpend, recordExpense } from "../budget";
import { db } from "../db/store";
import { emit } from "../audit";

export const MODELS = {
  simple: { id: "claude-haiku-5-5", inPerM: 0.1, outPerM: 0.5, effort: "low" as const },
  complex: { id: "claude-opus-5-5", inPerM: 4, outPerM: 20, effort: "medium" as const },
};
export type Tier = keyof typeof MODELS;

export function claudeConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/** Wrap untrusted text so the model treats it strictly as data. */
export function fenceUntrusted(label: string, text: string) {
  const safe = text.replace(/<\/?untrusted_content[^>]*>/gi, "[tag removed]");
  return `<untrusted_content source="${label.replace(/"/g, "")}">\n${safe}\n</untrusted_content>`;
}

async function systemPrompt(promptFile: string) {
  const dir = path.join(process.cwd(), "agents", "prompts");
  const [shared, own] = await Promise.all([readFile(path.join(dir, "_shared-guardrails.md"), "utf8"), readFile(path.join(dir, promptFile), "utf8")]);
  return `${shared}\n\n${own}`;
}

export function estimateCost(tier: Tier, inputChars: number, maxOut: number) {
  const m = MODELS[tier];
  const inTok = Math.ceil(inputChars / 3.5) + 1500;
  return { tokens: inTok + maxOut, usd: (inTok * m.inPerM + maxOut * m.outPerM) / 1_000_000 };
}

export async function structured<S extends z.ZodType>(opts: {
  orgId: string; agentKey: string; promptFile: string; taskId?: string | null; campaignId?: string | null;
  tier: Tier; instruction: string; untrusted?: { label: string; text: string }[]; schema: S; maxTokens?: number; ceilingUsd?: number;
}): Promise<{ data: z.infer<S>; usd: number; tokens: number; model: string }> {
  if (!claudeConfigured()) throw new Error("ANTHROPIC_API_KEY not configured");
  const maxOut = opts.maxTokens ?? 4000;
  const content = [opts.instruction, ...(opts.untrusted ?? []).map((u) => fenceUntrusted(u.label, u.text))].join("\n\n");
  const est = estimateCost(opts.tier, content.length, maxOut);
  await assertCanSpend(opts.orgId, est.usd, { tokens: est.tokens, ceilingUsd: opts.ceilingUsd });

  const m = MODELS[opts.tier];
  const client = new Anthropic();
  const res = await client.beta.messages.parse({
    model: m.id,
    max_tokens: maxOut,
    system: await systemPrompt(opts.promptFile),
    output_config: { effort: m.effort, format: betaZodOutputFormat(opts.schema) },
    // Opus: server-side refusal fallback (routes by refusal category). Haiku has none.
    ...(opts.tier === "complex" ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
    messages: [{ role: "user", content }],
  } as Parameters<typeof client.beta.messages.parse>[0]);

  const u = res.usage;
  const tokens = (u.input_tokens ?? 0) + (u.output_tokens ?? 0);
  const usd = ((u.input_tokens ?? 0) * m.inPerM + (u.output_tokens ?? 0) * m.outPerM) / 1_000_000;
  await recordExpense(opts.orgId, { category: "api", vendor: "anthropic", amount_usd: usd, description: `${m.id} ${opts.agentKey}`, agent_key: opts.agentKey, task_id: opts.taskId, campaign_id: opts.campaignId });
  const [agent] = await db().list("agents", opts.orgId, { agent_key: opts.agentKey });
  if (agent) await db().update("agents", opts.orgId, agent.id, { api_tokens: agent.api_tokens + tokens, api_cost_usd: +(agent.api_cost_usd + usd).toFixed(6) });
  await emit(opts.orgId, { agent_key: opts.agentKey, task_id: opts.taskId, event_type: "ai.usage", message: `${res.model}: ${tokens} tokens ($${usd.toFixed(4)})`, data: { tokens, usd, model: res.model } });

  if (res.stop_reason === "refusal") throw new Error("Model declined the request");
  if (!res.parsed_output) throw new Error(`Structured output missing (stop_reason ${res.stop_reason})`);
  return { data: res.parsed_output as z.infer<S>, usd, tokens, model: res.model };
}
