import "server-only";
// xAI Grok adapter (server-only). Uses the OpenAI-compatible Chat Completions endpoint:
//   POST {XAI_API_BASE}/chat/completions   Authorization: Bearer $XAI_API_KEY
// xAI also offers a newer Responses API; Chat Completions is kept because it is stable and simple.
// Model id and prices are configuration, not code: verify both against https://docs.x.ai before going live.
import { redactSecrets } from "./policy";

export interface GrokConfig { apiKey?: string; base: string; model: string; priceInPerM: number; priceOutPerM: number; timeoutMs: number }
export function grokConfig(): GrokConfig {
  return {
    apiKey: process.env.XAI_API_KEY || undefined,
    base: (process.env.XAI_API_BASE ?? "https://api.x.ai/v1").replace(/\/$/, ""),
    model: process.env.XAI_MODEL ?? "grok-4",
    priceInPerM: Number(process.env.XAI_PRICE_INPUT_PER_M ?? 3),
    priceOutPerM: Number(process.env.XAI_PRICE_OUTPUT_PER_M ?? 15),
    timeoutMs: Number(process.env.XAI_TIMEOUT_MS ?? 120_000),
  };
}
export const grokConfigured = () => !!process.env.XAI_API_KEY;

export interface GrokResult { text: string; inputTokens: number; outputTokens: number; costUsd: number; model: string; simulated: boolean }

export function priceTokens(cfg: Pick<GrokConfig, "priceInPerM" | "priceOutPerM">, inT: number, outT: number) {
  return Math.round(((inT * cfg.priceInPerM + outT * cfg.priceOutPerM) / 1_000_000) * 10_000) / 10_000;
}
/** Rough pre-flight projection used for spend checks (≈4 chars per token). */
export function projectCost(cfg: GrokConfig, promptChars: number, maxOutputTokens: number) {
  return priceTokens(cfg, Math.ceil(promptChars / 4), maxOutputTokens);
}

type Fetch = typeof fetch;
/** Call Grok. `fetchImpl` is injectable so the adapter is testable without network access. */
export async function grokChat(
  input: { system: string; user: string; maxOutputTokens?: number; temperature?: number; signal?: AbortSignal },
  cfg = grokConfig(),
  fetchImpl: Fetch = fetch,
): Promise<GrokResult> {
  if (!cfg.apiKey) throw new Error("XAI_API_KEY is not configured");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(new Error(`Grok request timed out after ${cfg.timeoutMs}ms`)), cfg.timeoutMs);
  input.signal?.addEventListener("abort", () => ctl.abort(input.signal!.reason));
  try {
    const res = await fetchImpl(`${cfg.base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.user },
        ],
        max_tokens: input.maxOutputTokens ?? 2000,
        temperature: input.temperature ?? 0.4,
      }),
      signal: ctl.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const err = new Error(`xAI API ${res.status}: ${body.slice(0, 300)}`) as Error & { retryable?: boolean };
      err.retryable = res.status === 429 || res.status >= 500;
      throw err;
    }
    const j = (await res.json()) as { model?: string; choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const text = redactSecrets(j.choices?.[0]?.message?.content ?? "");
    const inT = j.usage?.prompt_tokens ?? 0;
    const outT = j.usage?.completion_tokens ?? 0;
    return { text, inputTokens: inT, outputTokens: outT, costUsd: priceTokens(cfg, inT, outT), model: j.model ?? cfg.model, simulated: false };
  } finally {
    clearTimeout(timer);
  }
}

/** Connection test for Integrations → Test. */
export async function testGrok(): Promise<{ ok: boolean; detail: string }> {
  try {
    const r = await grokChat({ system: "Reply with the single word OK.", user: "ping", maxOutputTokens: 5 });
    return { ok: true, detail: `Model ${r.model} responded (${r.inputTokens}+${r.outputTokens} tokens, $${r.costUsd})` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * DEMO-ONLY offline drafter. Used exclusively in the demonstration environment when no key is configured.
 * Output is stamped SIMULATED and every record it produces carries `simulated: true`; it is never counted as real work.
 */
export function simulatedDraft(agentName: string, title: string, kind: string, requirements: string[]): GrokResult {
  const req = requirements.length ? requirements.map((r) => `- ${r}: addressed in section below`).join("\n") : "- [NEEDS INPUT: client requirements]";
  const code = kind === "development" || kind === "automation" ? "\n```html\n<!-- SIMULATED scaffold -->\n<section class=\"hero\"><h1>[NEEDS INPUT: headline]</h1><form><input name=\"email\"/></form></section>\n```\n" : "";
  const src = kind === "research" ? "\nSource: [unverified] — simulated draft, no sources were consulted.\n" : "";
  const text = `> SIMULATED OUTPUT — demonstration environment, generated without Grok. Not real work.\n\n## ${title}\nPrepared by ${agentName} (${kind}).\n\n### Requirement coverage\n${req}\n\n### Draft\n${requirements.join(". ")}. This simulated draft illustrates the structure a ${kind} deliverable takes in the PixelSpun production pipeline: an overview, the approach, the deliverable itself and open questions for the client. Every requirement listed above is mapped to a section, and gaps are marked for operator input rather than invented.${code}${src}\n### Open questions\n- [NEEDS INPUT: confirm brand voice and any assets]\n`;
  return { text, inputTokens: 0, outputTokens: 0, costUsd: 0, model: "simulated", simulated: true };
}
