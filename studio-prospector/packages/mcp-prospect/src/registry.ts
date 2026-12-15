import { z } from "zod";
import type { Ctx } from "./context.js";
import { ToolError, type ToolDef } from "./tool.js";
import { searchBusinesses } from "./tools/places.js";
import { fetchWebsite } from "./tools/website.js";
import { findEmail } from "./tools/email.js";
import {
  upsertCompany, upsertContact, saveResearch, saveScore, createMessageDraft,
  getLead, listLeads, getSettings, checkSuppression,
} from "./tools/crm.js";

export const TOOLS: ToolDef<any, any>[] = [
  searchBusinesses, fetchWebsite, findEmail,
  upsertCompany, upsertContact, saveResearch, saveScore, createMessageDraft,
  getLead, listLeads, getSettings, checkSuppression,
];

export type ToolResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string; code: string; issues?: { path: string; message: string }[] };

const MAX_LOGGED_CHARS = 20_000;
function forLog(v: unknown): any {
  const s = JSON.stringify(v ?? null);
  return s.length > MAX_LOGGED_CHARS ? { truncated: true, preview: s.slice(0, MAX_LOGGED_CHARS) } : JSON.parse(s);
}

/** Validate input with zod, run the tool, and log the call to AgentRun whatever happens. */
export async function callTool(ctx: Ctx, name: string, args: unknown): Promise<ToolResult> {
  const tool = TOOLS.find((t) => t.name === name);
  const run = await ctx.prisma.agentRun.create({
    data: { agent: `mcp:${name}`, parentId: ctx.parentRunId, input: forLog(args), status: "running" },
  });
  const finish = (status: "succeeded" | "failed", output: unknown, error?: string) =>
    ctx.prisma.agentRun.update({
      where: { id: run.id },
      data: { status, output: forLog(output), error, finishedAt: new Date() },
    });

  let result: ToolResult;
  if (!tool) {
    result = { ok: false, code: "unknown_tool", error: `Unknown tool: ${name}` };
  } else {
    const parsed = tool.input.safeParse(args ?? {});
    if (!parsed.success) {
      result = {
        ok: false,
        code: "invalid_input",
        error: "Invalid input: " + parsed.error.issues.map((i: z.core.$ZodIssue) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; "),
        issues: parsed.error.issues.map((i: z.core.$ZodIssue) => ({ path: i.path.join("."), message: i.message })),
      };
    } else {
      try {
        result = { ok: true, data: await tool.handler(parsed.data, ctx) };
      } catch (e) {
        result = e instanceof ToolError
          ? { ok: false, code: e.code, error: e.message }
          : { ok: false, code: "internal_error", error: e instanceof Error ? e.message : String(e) };
      }
    }
  }
  await finish(result.ok ? "succeeded" : "failed", result.ok ? result.data : result, result.ok ? undefined : result.error);
  return result;
}

/** JSON Schema for each tool's input, for the MCP tools/list response. */
export function toolList() {
  return TOOLS.map((t) => {
    const { $schema: _s, ...schema } = z.toJSONSchema(t.input, { io: "input" }) as Record<string, unknown>;
    return { name: t.name, description: t.description, inputSchema: { type: "object", ...schema } };
  });
}
