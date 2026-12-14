import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db, now } from "@/lib/db";
import type { AgentConfig, AgentId, AgentTask, Expense, JobEvent } from "@/lib/types";
import { AGENTS, agentById } from "@/lib/agents/registry";
import { allAgentConfigs, enqueue, getAgentConfig, cancelTask } from "@/lib/agents/queue";
import { audit, emit } from "@/lib/services/events";
import { startOfDay } from "@/lib/services/budget";
import { cronMatches } from "@/lib/cron";

function nextRun(expr: string) {
  if (!expr) return null;
  const t = new Date(Math.ceil(Date.now() / 60_000) * 60_000);
  for (let i = 0; i < 60 * 24 * 8; i++) {
    const d = new Date(t.getTime() + i * 60_000);
    if (cronMatches(expr, d)) return d.toISOString();
  }
  return null;
}

export const GET = route(async () => {
  await requireRole("viewer");
  const [configs, tasks, events, expenses] = await Promise.all([allAgentConfigs(), db.list<AgentTask>("agent_tasks"), db.list<JobEvent>("job_events"), db.list<Expense>("expenses")]);
  const day = startOfDay().toISOString();
  return {
    agents: AGENTS.map((def) => {
      const cfg = configs.find((c) => c.id === def.id)!;
      const mine = tasks.filter((t) => t.agentId === def.id);
      const running = mine.filter((t) => t.status === "running");
      const last = events.filter((e) => e.agentId === def.id).sort((a, b) => b.at.localeCompare(a.at))[0];
      return {
        ...def,
        config: cfg,
        state: cfg.status !== "active" ? cfg.status : running.length ? "working" : mine.some((t) => t.status === "pending") ? "queued" : "idle",
        current: running[0] ? { id: running[0].id, label: running[0].label, progress: running[0].progress, entity: running[0].entity } : null,
        queued: mine.filter((t) => t.status === "pending").length,
        doneToday: mine.filter((t) => t.status === "done" && (t.finishedAt ?? "") >= day).length,
        failedToday: mine.filter((t) => t.status === "failed" && (t.finishedAt ?? "") >= day).length,
        spendToday: expenses.filter((e) => e.agentId === def.id && e.at >= day).reduce((a, e) => a + e.amountUsd, 0),
        lastEvent: last ?? null,
        nextRun: cfg.status === "active" ? nextRun(cfg.schedule) : null,
      };
    }),
  };
});

export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ id: AgentId; action: "start" | "pause" | "resume" | "stop" | "run" | "configure" | "assign"; kind?: string; input?: Record<string, unknown>; config?: Partial<Pick<AgentConfig, "dailyBudgetUsd" | "schedule" | "settings">> }>(req);
  const def = agentById(b.id);
  if (!def) throw new HttpError(404, "Unknown agent");
  const cfg = await getAgentConfig(b.id);
  const save = (patch: Partial<AgentConfig>) => db.upsert("agents", { ...cfg, ...patch, updatedAt: now() } satisfies AgentConfig);
  switch (b.action) {
    case "pause":
      await save({ status: "paused" });
      break;
    case "resume":
    case "start":
      await save({ status: "active" });
      if (b.action === "start") {
        const kind = def.tasks.find((t) => t.scheduled)?.kind;
        if (kind) await enqueue(kind, { manual: true }, { label: `${def.tasks.find((t) => t.kind === kind)!.label} (manual start)` });
      }
      break;
    case "stop": {
      await save({ status: "stopped" });
      for (const t of (await db.list<AgentTask>("agent_tasks")).filter((t) => t.agentId === b.id && t.status === "pending")) await cancelTask(t.id);
      break;
    }
    case "configure": {
      if (u.role !== "owner") throw new HttpError(403, "Only the owner can change budgets and schedules");
      const c = b.config ?? {};
      if (c.schedule && c.schedule.trim().split(/\s+/).length !== 5) throw new HttpError(400, "Schedule must be a 5-field cron expression (UTC) or empty");
      await save({ dailyBudgetUsd: c.dailyBudgetUsd !== undefined ? Math.max(0, Number(c.dailyBudgetUsd)) : cfg.dailyBudgetUsd, schedule: c.schedule !== undefined ? c.schedule.trim() : cfg.schedule, settings: { ...cfg.settings, ...c.settings } });
      break;
    }
    case "run":
    case "assign": {
      const kind = b.kind ?? def.tasks[0].kind;
      if (!def.tasks.some((t) => t.kind === kind)) throw new HttpError(400, `${def.name} does not handle "${kind}"`);
      const t = await enqueue(kind, b.input ?? { manual: true }, { label: `${def.tasks.find((x) => x.kind === kind)!.label} (assigned by ${actorOf(u)})` });
      await audit(actorOf(u), "agent.task_assigned", { kind: "agent", id: b.id }, kind);
      return { task: t };
    }
  }
  await audit(actorOf(u), `agent.${b.action}`, { kind: "agent", id: b.id });
  await emit({ agentId: b.id, type: `agent.${b.action}`, level: b.action === "stop" ? "warn" : "info", message: `${def.name}: ${b.action} by ${actorOf(u)}`, entity: { kind: "agent", id: b.id }, href: `/agents/${b.id}` });
  return { ok: true };
});
