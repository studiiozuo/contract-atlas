import type { Options, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { prisma } from "@sp/db";
import { callTool, defaultCtx } from "@sp/mcp-prospect";
import { copywriter, researcher, scorer, scout, type AgentName } from "../src/agents.js";
import type { QueryFn } from "../src/runner.js";

export async function resetDb() {
  await prisma.leadEvent.deleteMany();
  await prisma.message.deleteMany();
  await prisma.score.deleteMany();
  await prisma.research.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.company.deleteMany();
  await prisma.agentRun.deleteMany();
  await prisma.suppression.deleteMany();
  await prisma.settings.deleteMany();
  await prisma.settings.create({
    data: {
      studioName: "Test Studio", portfolioUrl: "https://portfolio.test", senderName: "Sam", senderEmail: "sam@studio.test",
      postalAddress: "1 Test St", icp: { industries: ["SaaS"], sizes: [], locations: [], notes: "" },
      offer: { services: [], priceMin: 1, priceMax: 2, currency: "USD", pitch: "" }, tone: "plain",
      followupDays: [4, 9], sendSpacingSec: { min: 90, max: 420 },
    },
  });
}

export function agentOf(options: Options): AgentName {
  const s = options.systemPrompt;
  if (s === scout.system) return "scout";
  if (s === researcher.system) return "researcher";
  if (s === scorer.system) return "scorer";
  if (s === copywriter.system) return "copywriter";
  throw new Error("unknown agent");
}

export function result(structured: unknown, costUsd = 0.1, subtype: "success" | "error_max_budget_usd" | "error_during_execution" = "success"): SDKMessage {
  return {
    type: "result", subtype, is_error: subtype !== "success", num_turns: 3, duration_ms: 1, duration_api_ms: 1,
    result: "", stop_reason: "end_turn", total_cost_usd: costUsd,
    usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 500, cache_creation_input_tokens: 0 },
    modelUsage: {}, permission_denials: [], structured_output: structured, errors: subtype === "success" ? undefined : ["boom"],
    uuid: "00000000-0000-0000-0000-000000000000", session_id: "s",
  } as unknown as SDKMessage;
}

const DRAFT_TAIL = "\n\n{{senderName}}, {{studioName}}\n{{postalAddress}}\nNot interested? {{unsubscribeUrl}}";

export interface FakeOptions {
  /** Companies the scout "finds". */
  found?: { name: string; domain: string; industry?: string }[];
  /** Score evidence per domain (defaults to a strong fit). */
  signals?: Record<string, Partial<import("@sp/db").ScoreSignals>>;
  costUsd?: number;
  /** Called before each agent runs; throw to simulate a crash. */
  before?: (agent: AgentName, options: Options, call: number, prompt: string) => void | Promise<void>;
  /** Replace the structured output of an agent call. */
  override?: (agent: AgentName, call: number) => SDKMessage | undefined;
}

/**
 * A stand-in for the Agent SDK's query(): each "agent" does what the real one is
 * told to, by calling the real MCP tools in-process, then returns structured output.
 */
export function fakeQuery(f: FakeOptions = {}) {
  const calls: { agent: AgentName; options: Options; prompt: string }[] = [];
  let inFlight = 0;
  const stats = { maxInFlight: 0 };

  const fn: QueryFn = async function* ({ prompt, options }) {
    const agent = agentOf(options);
    const n = calls.push({ agent, options, prompt });
    inFlight++;
    stats.maxInFlight = Math.max(stats.maxInFlight, inFlight);
    try {
      await f.before?.(agent, options, n, prompt);
      await new Promise((r) => setTimeout(r, 5));
      const overridden = f.override?.(agent, n);
      if (overridden) { yield overridden; return; }
      const env = (options.mcpServers!.prospect as { env: Record<string, string> }).env;
      const ctx = { ...defaultCtx(), parentRunId: env.PROSPECT_PARENT_RUN_ID };
      const tool = async (name: string, args: unknown) => {
        const r = await callTool(ctx, name, args);
        if (!r.ok) throw new Error(`${name}: ${r.error}`);
        return r.data as any;
      };
      const companyId = /\(id (\w+)\)/.exec(prompt)?.[1];
      // Like the SDK, an agent never spends past the budget it was granted (in tests; real calls can overshoot by part of a turn).
      const cost = Math.min(f.costUsd ?? 0.1, options.maxBudgetUsd ?? Infinity);

      if (agent === "scout") {
        const ids: string[] = [];
        for (const c of f.found ?? []) {
          const r = await tool("upsert_company", { ...c, source: "google_places" });
          if (r.created) ids.push(r.company.id);
        }
        yield result({ companyIds: ids, queries: ["q"], notes: "" }, cost);
      } else if (agent === "researcher") {
        await tool("save_research", { companyId, websiteSummary: "They sell software.", hasVideoOnSite: false });
        yield result({ saved: true, notes: "" }, cost);
      } else if (agent === "scorer") {
        const lead = await tool("get_lead", { id: companyId });
        await tool("upsert_contact", { companyId, email: `marketing@${lead.domain}`, emailConfidence: 90 });
        yield result({
          industryFit: "core", industryNote: "", videoState: "none", videoNote: "",
          budgetSignals: [{ signal: "recent_funding", evidence: "" }, { signal: "marketing_team", evidence: "" }],
          verySmallBusiness: false, triggers: [{ type: "funding", recent: true, detail: "" }], summary: "Good fit.",
          ...f.signals?.[lead.domain],
        }, cost);
      } else {
        const lead = await tool("get_lead", { id: companyId });
        const named = /for contact (\S+) </.exec(prompt)?.[1];
        const contactId = named ?? lead.contacts[0].id;
        await tool("create_message_draft", { companyId, contactId, type: "initial", subject: "Idea", body: "Hi there, a short idea. {{portfolioUrl}}" + DRAFT_TAIL });
        await tool("create_message_draft", { companyId, contactId, type: "followup1", subject: "Re: Idea", body: "One more angle." + DRAFT_TAIL });
        await tool("create_message_draft", { companyId, contactId, type: "followup2", subject: "Re: Idea", body: "Closing the loop." + DRAFT_TAIL });
        yield result({ drafted: ["initial", "followup1", "followup2"], idea: "x", notes: "" }, cost);
      }
    } finally {
      inFlight--;
    }
  };
  return Object.assign(fn, { calls, stats });
}

export const noSleep = async () => {};
