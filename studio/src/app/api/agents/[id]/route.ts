import { after } from "next/server";
import { z } from "zod";
import { body, fail, handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { agentById } from "@/lib/agents/registry";
import { enqueue, drainQueue, runAgent } from "@/lib/agents/runner";
import { activity, getAgentConfigs } from "@/lib/services";
import { isValidCron } from "@/lib/cron";
import type { AgentConfig, AgentRun, AgentTask } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Op = z.discriminatedUnion("op", [
  z.object({ op: z.literal("start"), task: z.string().max(40).optional(), wait: z.boolean().optional() }),
  z.object({ op: z.literal("pause") }),
  z.object({ op: z.literal("resume") }),
  z.object({ op: z.literal("stop") }),
  z.object({
    op: z.literal("configure"),
    monthlyBudgetUsd: z.coerce.number().min(0).max(1000).optional(),
    dailyRunLimit: z.coerce.number().int().min(0).max(500).optional(),
    batchSize: z.coerce.number().int().min(1).max(1000).optional(),
    schedule: z.string().max(60).optional(),
  }),
]);

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await params).id;
    const runs = (await db.where<AgentRun>("agent_runs", "agentId", id)).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 25);
    return ok({ runs });
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await params).id;
    const def = agentById(id);
    if (!def) return fail("Unknown agent", 404);
    const cfg = (await getAgentConfigs())[id];
    const o = await body(req, Op);
    const save = (patch: Partial<AgentConfig>) => db.upsert<AgentConfig>("agent_configs", { ...cfg, ...patch });
    switch (o.op) {
      case "start": {
        const task = o.task ?? def.tasks[0].id;
        if (!def.tasks.some((t) => t.id === task)) return fail("Unknown task");
        if (o.wait) return ok({ run: await runAgent(id, task, {}) });
        const t: AgentTask = await enqueue(id, task, { manual: true });
        after(async () => {
          await drainQueue(3, 280_000);
        });
        return ok({ queued: t.id });
      }
      case "pause":
        await save({ paused: true });
        await activity("agent", `${def.name} paused`, { agentId: id });
        return ok({ paused: true });
      case "resume":
        await save({ paused: false, enabled: true });
        await activity("agent", `${def.name} resumed`, { agentId: id });
        return ok({ paused: false });
      case "stop": {
        await save({ stopRequested: true });
        for (const t of await db.where<AgentTask>("agent_tasks", "agentId", id)) if (t.status === "pending") await db.upsert("agent_tasks", { ...t, status: "cancelled" as const });
        await activity("agent", `${def.name}: stop requested; queued tasks cancelled`, { agentId: id });
        return ok({ stopping: true });
      }
      case "configure": {
        if (o.schedule === "off") o.schedule = "";
        if (o.schedule && !isValidCron(o.schedule)) return fail("Schedule must be a 5-field cron expression (UTC)");
        const { op: _op, schedule, ...rest } = o;
        void _op;
        await save({ ...rest, schedule: schedule === "" ? undefined : schedule ?? cfg.schedule });
        return ok((await getAgentConfigs())[id]);
      }
    }
  });
}
