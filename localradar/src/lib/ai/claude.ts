import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { env, hasAnthropic } from "../server/env";

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ ...(env.anthropicKey ? { apiKey: env.anthropicKey } : {}), timeout: 30_000, maxRetries: 1 }));

export class AiUnavailable extends Error {}

/**
 * One structured-output call. Server-side refusal fallback is enabled ("default"
 * routing). Returns null on refusal so callers use their deterministic fallback.
 */
export async function structured<S extends z.ZodType>(opts: { system: string; user: string; schema: S; maxTokens?: number }): Promise<z.infer<S> | null> {
  if (!hasAnthropic()) throw new AiUnavailable("Claude is not configured (run `ant auth login` or set ANTHROPIC_API_KEY)");
  const res = await anthropic().beta.messages.parse({
    model: env.anthropicModel,
    max_tokens: opts.maxTokens ?? 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(opts.schema) },
    system: opts.system,
    messages: [{ role: "user", content: opts.user }],
  });
  if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") return null;
  return (res.parsed_output as z.infer<S> | null) ?? null;
}
