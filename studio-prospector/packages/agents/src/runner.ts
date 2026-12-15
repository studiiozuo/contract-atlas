import os from "node:os";
import { z } from "zod";
import { query as sdkQuery, type Options, type SDKMessage, type SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import { prisma } from "@sp/db";
import { DEFAULT_MODEL, mcpServerConfig } from "./config.js";

export type QueryFn = (params: { prompt: string; options: Options }) => AsyncIterable<SDKMessage>;

export type ProspectTool =
  | "search_businesses" | "fetch_website" | "find_email" | "upsert_company" | "upsert_contact"
  | "save_research" | "save_score" | "create_message_draft" | "get_lead" | "list_leads"
  | "get_settings" | "check_suppression";

export interface AgentSpec<O extends z.ZodType> {
  name: "scout" | "researcher" | "scorer" | "copywriter";
  system: string;
  tools: ProspectTool[];
  output: O;
  effort: "low" | "medium" | "high";
  maxTurns: number;
  /** Most this agent may spend on one call, before the run's remaining budget is applied. */
  maxUsd: number;
}

export interface RunAgentOptions {
  parentRunId: string;
  companyId?: string;
  input: unknown;
  budgetUsd: number;
  queryFn?: QueryFn;
  model?: string;
  signal?: AbortSignal;
}

export interface AgentOutcome<T> {
  runId: string;
  output: T;
  costUsd: number;
}

/** An agent run that failed. `retriable` is false for budget stops and invalid configuration. */
export class AgentError extends Error {
  constructor(message: string, readonly runId: string, readonly costUsd: number, readonly retriable: boolean) {
    super(message);
  }
}

export const mcpToolName = (t: ProspectTool) => `mcp__prospect__${t}`;

export const ALL_TOOLS: ProspectTool[] = [
  "search_businesses", "fetch_website", "find_email", "upsert_company", "upsert_contact", "save_research",
  "save_score", "create_message_draft", "get_lead", "list_leads", "get_settings", "check_suppression",
];

/** JSON Schema for structured output. Claude Code rejects the draft-2020-12 `$schema` key zod adds, so drop it. */
export function outputSchema(s: z.ZodType): Record<string, unknown> {
  const { $schema: _drop, ...schema } = z.toJSONSchema(s, { io: "input" }) as Record<string, unknown>;
  return schema;
}

/** SDK options for one agent: our MCP tools only, no built-in tools, no user/project settings. */
export function buildOptions(spec: AgentSpec<z.ZodType>, runId: string, budgetUsd: number, model: string, signal?: AbortSignal): Options {
  const abortController = new AbortController();
  signal?.addEventListener("abort", () => abortController.abort(), { once: true });
  return {
    model,
    effort: spec.effort,
    systemPrompt: spec.system,
    tools: [], // no Bash, Read, Write, WebFetch...: the MCP tools are the whole surface
    allowedTools: spec.tools.map(mcpToolName),
    // allowedTools only pre-approves; also hide every other prospect tool from this agent.
    disallowedTools: ALL_TOOLS.filter((t) => !spec.tools.includes(t)).map(mcpToolName),
    permissionMode: "dontAsk", // anything not in allowedTools is denied, never prompted
    mcpServers: { prospect: mcpServerConfig(runId) },
    strictMcpConfig: true,
    settingSources: [], // ignore ~/.claude and project settings, hooks and CLAUDE.md
    persistSession: false,
    maxTurns: spec.maxTurns,
    maxBudgetUsd: budgetUsd,
    outputFormat: { type: "json_schema", schema: outputSchema(spec.output) },
    cwd: os.tmpdir(),
    abortController,
  };
}

/** Run one agent, log it to AgentRun (tokens, cost, output, errors), and validate its structured output. */
export async function runAgent<O extends z.ZodType>(spec: AgentSpec<O>, prompt: string, o: RunAgentOptions): Promise<AgentOutcome<z.infer<O>>> {
  const model = o.model ?? DEFAULT_MODEL;
  const run = await prisma.agentRun.create({
    data: { agent: spec.name, parentId: o.parentRunId, companyId: o.companyId, input: o.input as object, status: "running" },
  });
  const queryFn = o.queryFn ?? (sdkQuery as QueryFn);
  let result: SDKResultMessage | undefined;
  let toolCalls = 0;
  let lastText = "";

  const finish = (data: { status: "succeeded" | "failed" | "cancelled"; output?: unknown; error?: string }) =>
    prisma.agentRun.update({
      where: { id: run.id },
      data: {
        ...data,
        output: data.output === undefined ? undefined : (data.output as object),
        inputTokens: result ? result.usage.input_tokens + result.usage.cache_read_input_tokens + result.usage.cache_creation_input_tokens : 0,
        outputTokens: result?.usage.output_tokens ?? 0,
        costUsd: result?.total_cost_usd ?? 0,
        finishedAt: new Date(),
      },
    });

  try {
    for await (const msg of queryFn({ prompt, options: buildOptions(spec, run.id, o.budgetUsd, model, o.signal) })) {
      if (msg.type === "assistant") {
        for (const b of msg.message.content) {
          if (b.type === "tool_use") toolCalls++;
          else if (b.type === "text") lastText = b.text;
        }
      } else if (msg.type === "result") {
        result = msg;
      }
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await finish({ status: o.signal?.aborted ? "cancelled" : "failed", error: message });
    throw new AgentError(`${spec.name}: ${message}`, run.id, result?.total_cost_usd ?? 0, !o.signal?.aborted);
  }

  const cost = result?.total_cost_usd ?? 0;
  if (!result) {
    await finish({ status: "failed", error: "Agent ended without a result" });
    throw new AgentError(`${spec.name}: ended without a result`, run.id, cost, true);
  }
  if (result.subtype !== "success") {
    const error = `${result.subtype}${result.errors?.length ? ": " + result.errors.join("; ") : ""}`;
    await finish({ status: "failed", error, output: { toolCalls, lastText } });
    throw new AgentError(`${spec.name}: ${error}`, run.id, cost, result.subtype !== "error_max_budget_usd");
  }
  const parsed = spec.output.safeParse(result.structured_output);
  if (!parsed.success) {
    const error = "Invalid structured output: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    await finish({ status: "failed", error, output: { raw: result.structured_output ?? null, lastText, toolCalls } });
    throw new AgentError(`${spec.name}: ${error}`, run.id, cost, true);
  }
  await finish({ status: "succeeded", output: { result: parsed.data, toolCalls, turns: result.num_turns } });
  return { runId: run.id, output: parsed.data, costUsd: cost };
}
