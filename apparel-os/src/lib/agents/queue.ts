import "server-only";
// Persistent agent task queue. Tasks live in `agent_tasks`, are claimed atomically with a lease, retried with
// exponential backoff, and recovered if a worker dies mid-task. Drained by: after() hooks on API requests,
// /api/cron/tick (Vercel Cron), and `npm run worker` (long-running process). None depend on a Claude Code session.
import { db, newId, now } from "../db";
import type { AgentConfig, AgentId, AgentTask, Batch, EntityRef } from "../types";
import { AGENTS, agentById, agentForKind } from "./registry";
import { emit, notify } from "../services/events";
import { cronMatches } from "../cron";

export interface TaskCtx {
  task: AgentTask;
  progress: (done: number, total: number, note?: string) => Promise<void>;
  cost: (usd: number) => void;
}
export type Handler = (input: Record<string, unknown>, ctx: TaskCtx) => Promise<Record<string, unknown> | void>;
const handlers = new Map<string, Handler>();
export function registerHandler(kind: string, h: Handler) {
  handlers.set(kind, h);
}

export async function getAgentConfig(id: AgentId): Promise<AgentConfig> {
  const stored = await db.get<AgentConfig>("agents", id);
  const def = agentById(id)!;
  return stored ?? { id, status: "active", dailyBudgetUsd: def.defaultDailyBudgetUsd, schedule: def.defaultSchedule, settings: {}, updatedAt: new Date(0).toISOString() };
}
export async function allAgentConfigs() {
  return Promise.all(AGENTS.map((a) => getAgentConfig(a.id)));
}

export async function enqueue(kind: string, input: Record<string, unknown>, opts: { label?: string; entity?: EntityRef; batchId?: string; idempotencyKey?: string; runAfter?: Date; maxAttempts?: number } = {}): Promise<AgentTask> {
  const agent = agentForKind(kind);
  if (!agent) throw new Error(`No agent handles task kind "${kind}"`);
  if (opts.idempotencyKey) {
    const dup = (await db.list<AgentTask>("agent_tasks")).find((t) => t.idempotencyKey === opts.idempotencyKey && t.status !== "failed" && t.status !== "cancelled");
    if (dup) return dup;
  }
  const task: AgentTask = {
    id: newId("tsk_"),
    agentId: agent.id,
    kind,
    label: opts.label ?? agent.tasks.find((t) => t.kind === kind)?.label ?? kind,
    input,
    status: "pending",
    progress: { done: 0, total: 1 },
    attempts: 0,
    maxAttempts: opts.maxAttempts ?? 3,
    runAfter: (opts.runAfter ?? new Date()).toISOString(),
    createdAt: now(),
    costUsd: 0,
    batchId: opts.batchId,
    idempotencyKey: opts.idempotencyKey,
    entity: opts.entity,
  };
  await db.upsert("agent_tasks", task);
  return task;
}

export async function createBatch(label: string, kind: string, createdBy: string, taskIds: string[] = []): Promise<Batch> {
  const b: Batch = { id: newId("bat_"), label, kind, taskIds, createdAt: now(), createdBy };
  await db.upsert("batches", b);
  return b;
}

const LEASE_MS = 5 * 60_000;

async function runOne(task: AgentTask): Promise<boolean> {
  const claimed = await db.claim<AgentTask>("agent_tasks", task.id, "pending", {
    status: "running",
    attempts: task.attempts + 1,
    startedAt: now(),
    leaseUntil: new Date(Date.now() + LEASE_MS).toISOString(),
    error: undefined,
  });
  if (!claimed) return false; // another worker took it
  let cost = 0;
  const ctx: TaskCtx = {
    task: claimed,
    cost: (usd) => {
      cost += usd;
    },
    progress: async (done, total, note) => {
      claimed.progress = { done, total, note };
      const cur = await db.get<AgentTask>("agent_tasks", claimed.id);
      if (cur && cur.status === "running") await db.upsert("agent_tasks", { ...cur, progress: claimed.progress, leaseUntil: new Date(Date.now() + LEASE_MS).toISOString() });
    },
  };
  const h = handlers.get(task.kind);
  try {
    if (!h) throw new Error(`Handler for "${task.kind}" is not registered`);
    const result = (await h(claimed.input, ctx)) ?? {};
    const cur = (await db.get<AgentTask>("agent_tasks", claimed.id)) ?? claimed;
    await db.upsert("agent_tasks", { ...cur, status: "done", finishedAt: now(), result, costUsd: cur.costUsd + cost, progress: { ...cur.progress, done: cur.progress.total } });
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const cur = (await db.get<AgentTask>("agent_tasks", claimed.id)) ?? claimed;
    const retry = cur.attempts < cur.maxAttempts && !(e instanceof PermanentError);
    const delay = 2 ** cur.attempts * 30_000; // 1m, 2m, 4m…
    await db.upsert("agent_tasks", {
      ...cur,
      status: retry ? "pending" : "failed",
      error: msg,
      costUsd: cur.costUsd + cost,
      finishedAt: retry ? undefined : now(),
      runAfter: retry ? new Date(Date.now() + delay).toISOString() : cur.runAfter,
      leaseUntil: undefined,
    });
    await emit({ agentId: cur.agentId, taskId: cur.id, type: retry ? "task.retry" : "task.failed", level: retry ? "warn" : "error", message: `${cur.label}: ${msg}${retry ? ` — retrying in ${Math.round(delay / 60000)}m` : ""}`, entity: cur.entity ?? { kind: "task", id: cur.id }, href: `/agents/${cur.agentId}` });
    if (!retry) await notify({ kind: "fulfillment_error", title: `${agentById(cur.agentId)?.name}: task failed`, body: `${cur.label} — ${msg}`, links: [{ label: "Open agent", href: `/agents/${cur.agentId}` }] });
    return false;
  }
}

/** A failure that retrying cannot fix (validation, missing credentials). */
export class PermanentError extends Error {}

let draining: Promise<{ processed: number }> | null = null;
/** Process due tasks. Re-entrant calls in the same process share one drain loop. */
export function drain(opts: { maxTasks?: number; deadlineMs?: number } = {}) {
  if (draining) return draining;
  draining = (async () => {
    const start = Date.now();
    let processed = 0;
    try {
      for (let loop = 0; loop < 50; loop++) {
        const all = await db.list<AgentTask>("agent_tasks");
        // recover expired leases (crashed worker)
        for (const t of all.filter((t) => t.status === "running" && t.leaseUntil && new Date(t.leaseUntil).getTime() < Date.now()))
          await db.upsert("agent_tasks", { ...t, status: "pending", leaseUntil: undefined, error: "Recovered after worker interruption" });
        const configs = new Map((await allAgentConfigs()).map((c) => [c.id, c]));
        const due = all
          .filter((t) => t.status === "pending" && new Date(t.runAfter).getTime() <= Date.now() && configs.get(t.agentId)?.status === "active")
          .sort((a, b) => a.runAfter.localeCompare(b.runAfter));
        if (!due.length) break;
        for (const t of due) {
          if (Date.now() - start > (opts.deadlineMs ?? 55_000) || processed >= (opts.maxTasks ?? 40)) return { processed };
          if (await runOne(t)) processed++;
        }
      }
      return { processed };
    } finally {
      draining = null;
    }
  })();
  return draining;
}

export async function retryTask(id: string) {
  const t = await db.get<AgentTask>("agent_tasks", id);
  if (!t || (t.status !== "failed" && t.status !== "cancelled")) return null;
  const next: AgentTask = { ...t, status: "pending", attempts: 0, error: undefined, runAfter: now(), finishedAt: undefined };
  await db.upsert("agent_tasks", next);
  return next;
}
export async function cancelTask(id: string) {
  return db.claim<AgentTask>("agent_tasks", id, "pending", { status: "cancelled", finishedAt: now() });
}

/** Enqueue each agent's scheduled task for every cron slot in the look-back window that has not run yet. */
export async function scheduleDue(at = new Date(), windowMinutes = Number(process.env.CRON_WINDOW_MINUTES ?? 1440)) {
  const configs = await allAgentConfigs();
  const queued: string[] = [];
  for (const def of AGENTS) {
    const cfg = configs.find((c) => c.id === def.id)!;
    const kind = def.tasks.find((t) => t.scheduled)?.kind;
    if (!cfg.schedule || cfg.status !== "active" || !kind) continue;
    for (let m = 0; m < windowMinutes; m++) {
      const t = new Date(at.getTime() - m * 60_000);
      if (!cronMatches(cfg.schedule, t)) continue;
      const slot = t.toISOString().slice(0, 16);
      await enqueue(kind, { scheduled: true, slot }, { idempotencyKey: `sched:${def.id}:${slot}`, label: `${def.tasks.find((x) => x.kind === kind)!.label} (scheduled ${slot.slice(11)} UTC)` });
      queued.push(`${def.id}@${slot}`);
      break; // most recent slot only — no backlog storms
    }
  }
  return queued;
}

export async function pruneTasks(days = 21) {
  const cutoff = Date.now() - days * 86400_000;
  for (const t of await db.list<AgentTask>("agent_tasks")) if ((t.status === "done" || t.status === "cancelled") && new Date(t.createdAt).getTime() < cutoff) await db.remove("agent_tasks", t.id);
}
