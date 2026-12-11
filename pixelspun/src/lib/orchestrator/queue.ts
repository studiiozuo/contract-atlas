import "server-only";
// Persistent task engine. Agents never call each other: they exchange structured task rows.
// Guarantees: idempotent enqueue, dependency ordering, leases (crash recovery), retry with
// exponential backoff, dead-letter queue, per-org concurrency, agent pause, workforce pause,
// emergency stop, deadlines, and bounded work per tick (no agent runs indefinitely).
import { AGENT_BY_KEY, agentForTaskType, levelForXp } from "../agents";
import { audit, emit } from "../audit";
import { BudgetError, getLimits } from "../budget";
import { db } from "../db/store";
import type { AgentTask, Json, OrgSettings } from "../db/types";
import { getSettings } from "../org";
import { HANDLERS, type HandlerResult } from "./handlers";

const LEASE_MS = Number(process.env.TASK_LEASE_MS ?? 30 * 60_000);
const BACKOFF_BASE_MS = Number(process.env.TASK_BACKOFF_BASE_MS ?? 5_000);
/** Task types that do media processing or external work — refused while EMERGENCY STOP is on. */
export const PROCESSING_TYPES = new Set(["source.probe", "source.transcribe", "clip.analyze", "clip.render", "clip.inspect", "distribution.prepare", "campaign.parse_terms"]);

import { NonRetryableError } from "./errors";
export { NonRetryableError };

export interface EnqueueInput {
  task_type: string; input?: Json; campaign_id?: string | null; parent_task_id?: string | null; depends_on?: string[];
  priority?: number; idempotency_key: string; deadline?: string | null; cost_ceiling_usd?: number; max_retries?: number;
  requires_approval?: boolean; output_schema?: string;
}

export async function enqueue(orgId: string, t: EnqueueInput): Promise<AgentTask> {
  const def = agentForTaskType(t.task_type);
  const store = db();
  const existing = await store.list("agent_tasks", orgId, { idempotency_key: t.idempotency_key });
  if (existing[0]) return existing[0];
  const [agent] = await store.list("agents", orgId, { agent_key: def.key });
  try {
    const task = await store.insert("agent_tasks", {
      org_id: orgId, campaign_id: t.campaign_id ?? null, agent_id: agent?.id ?? null, agent_key: def.key, task_type: t.task_type,
      parent_task_id: t.parent_task_id ?? null, depends_on: t.depends_on ?? [], priority: t.priority ?? 50,
      status: t.depends_on?.length ? "waiting_dependencies" : "queued", input_payload: t.input ?? {}, output_schema: t.output_schema ?? t.task_type,
      max_retries: t.max_retries ?? 3, deadline: t.deadline ?? null, cost_ceiling_usd: t.cost_ceiling_usd ?? 0,
      requires_approval: t.requires_approval ?? false, idempotency_key: t.idempotency_key, run_after: new Date().toISOString(),
    });
    await emit(orgId, { agent_key: def.key, task_id: task.id, campaign_id: task.campaign_id, event_type: "task.queued", message: `${def.name} (${def.role}) queued ${t.task_type}` });
    return task;
  } catch (e) {
    // lost an idempotency race: return the winner
    const again = await store.list("agent_tasks", orgId, { idempotency_key: t.idempotency_key });
    if (again[0]) return again[0];
    throw e;
  }
}

async function setAgent(orgId: string, agentKey: string, patch: Parameters<ReturnType<typeof db>["update"]>[3]) {
  const [a] = await db().list("agents", orgId, { agent_key: agentKey });
  if (a) await db().update("agents", orgId, a.id, { ...patch, last_active_at: new Date().toISOString() } as never);
  return a;
}

function backoffMs(retry: number) {
  return Math.min(BACKOFF_BASE_MS * 2 ** retry, 30 * 60_000);
}

async function failTask(orgId: string, task: AgentTask, err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  const retryable = !(err instanceof NonRetryableError) && !(err instanceof BudgetError);
  const store = db();
  if (retryable && task.retry_count < task.max_retries) {
    const next = new Date(Date.now() + backoffMs(task.retry_count)).toISOString();
    await store.compareAndSet("agent_tasks", orgId, task.id, { status: "running" }, { status: "queued", retry_count: task.retry_count + 1, run_after: next, error: msg, lease_expires_at: null });
    await emit(orgId, { agent_key: task.agent_key, task_id: task.id, campaign_id: task.campaign_id, event_type: "task.retry", level: "warn", message: `${task.task_type} failed (attempt ${task.retry_count + 1}/${task.max_retries + 1}), retrying: ${msg}` });
  } else {
    const status = err instanceof BudgetError ? "blocked" : "dead_letter";
    await store.compareAndSet("agent_tasks", orgId, task.id, { status: "running" }, { status, error: msg, finished_at: new Date().toISOString(), lease_expires_at: null });
    await emit(orgId, { agent_key: task.agent_key, task_id: task.id, campaign_id: task.campaign_id, event_type: status === "blocked" ? "task.blocked" : "task.dead_letter", level: "error", message: `${task.task_type} ${status === "blocked" ? "blocked by budget" : "moved to dead-letter queue"}: ${msg}` });
  }
  const a = await setAgent(orgId, task.agent_key, { status: err instanceof BudgetError ? "BLOCKED" : "FAILED", current_task_id: null });
  if (a) await db().update("agents", orgId, a.id, { tasks_failed: a.tasks_failed + 1 });
}

export async function runTask(orgId: string, task: AgentTask, settings: OrgSettings) {
  const def = AGENT_BY_KEY[task.agent_key];
  const handler = HANDLERS[task.task_type];
  await setAgent(orgId, task.agent_key, { status: def.workingStatus, current_task_id: task.id });
  await emit(orgId, { agent_key: task.agent_key, task_id: task.id, campaign_id: task.campaign_id, event_type: "task.started", message: `${def.name} started ${task.task_type}` });
  let result: HandlerResult;
  try {
    if (!handler) throw new NonRetryableError(`No handler for ${task.task_type}`);
    result = await handler({ orgId, task, settings });
  } catch (e) {
    await failTask(orgId, task, e);
    return;
  }
  const now = new Date().toISOString();
  const store = db();
  if (result.status === "succeeded") {
    const ok = await store.compareAndSet("agent_tasks", orgId, task.id, { status: "running" }, { status: "succeeded", output_payload: result.output ?? {}, finished_at: now, lease_expires_at: null, cost_usd: result.cost_usd ?? 0, error: null });
    if (!ok) return; // cancelled meanwhile
    const a = await setAgent(orgId, task.agent_key, { status: "IDLE", current_task_id: null });
    if (a) {
      const xp = a.xp + (result.xp ?? 10);
      await store.update("agents", orgId, a.id, { xp, level: levelForXp(xp), tasks_completed: a.tasks_completed + 1 });
      if (levelForXp(xp) > a.level) await emit(orgId, { agent_key: a.agent_key, event_type: "agent.promoted", level: "success", message: `${a.name} reached level ${levelForXp(xp)}` });
    }
    await emit(orgId, { agent_key: task.agent_key, task_id: task.id, campaign_id: task.campaign_id, event_type: "task.succeeded", level: "success", message: result.message ?? `${def.name} completed ${task.task_type}` });
  } else if (result.status === "blocked") {
    await store.compareAndSet("agent_tasks", orgId, task.id, { status: "running" }, { status: "blocked", error: result.reason, output_payload: result.output ?? null, lease_expires_at: null });
    await setAgent(orgId, task.agent_key, { status: "BLOCKED", current_task_id: null });
    await emit(orgId, { agent_key: task.agent_key, task_id: task.id, campaign_id: task.campaign_id, event_type: "task.blocked", level: "warn", message: `${def.name} blocked: ${result.reason}` });
  } else {
    await store.compareAndSet("agent_tasks", orgId, task.id, { status: "running" }, { status: "waiting_approval", approval_request_id: result.approval_id, output_payload: result.output ?? null, lease_expires_at: null });
    await setAgent(orgId, task.agent_key, { status: "WAITING_FOR_APPROVAL", current_task_id: task.id });
    await emit(orgId, { agent_key: task.agent_key, task_id: task.id, campaign_id: task.campaign_id, event_type: "task.waiting_approval", level: "warn", message: result.message ?? `${def.name} is waiting for human approval` });
  }
}

const running = new Set<string>();

/** One bounded pass of the scheduler for an organization. Safe to call repeatedly. */
export async function tick(orgId: string, opts: { maxTasks?: number } = {}) {
  if (running.has(orgId)) return { skipped: "tick_in_progress", ran: 0 };
  running.add(orgId);
  try {
    return await tickInner(orgId, opts.maxTasks ?? 20);
  } finally {
    running.delete(orgId);
  }
}

async function tickInner(orgId: string, maxTasks: number) {
  const store = db();
  const settings = await getSettings(orgId);
  const now = new Date();
  const nowIso = now.toISOString();

  // 1. recover expired leases (worker crashed mid-task)
  for (const t of await store.list("agent_tasks", orgId, { status: "running" })) {
    if (t.lease_expires_at && t.lease_expires_at < nowIso) await failTask(orgId, t, new Error("lease expired (worker stopped mid-task)"));
  }
  // 2. dependencies
  const all = await store.list("agent_tasks", orgId, { status: ["waiting_dependencies"] });
  for (const t of all) {
    const deps = await Promise.all(t.depends_on.map((id) => store.get("agent_tasks", orgId, id)));
    if (deps.some((d) => !d || ["failed", "dead_letter", "cancelled"].includes(d.status)))
      await store.compareAndSet("agent_tasks", orgId, t.id, { status: "waiting_dependencies" }, { status: "cancelled", error: "a dependency failed or was cancelled", finished_at: nowIso });
    else if (deps.every((d) => d!.status === "succeeded")) await store.compareAndSet("agent_tasks", orgId, t.id, { status: "waiting_dependencies" }, { status: "queued", run_after: nowIso });
  }
  // 3. deadlines
  for (const t of await store.list("agent_tasks", orgId, { status: "queued" })) {
    if (t.deadline && t.deadline < nowIso) {
      await store.compareAndSet("agent_tasks", orgId, t.id, { status: "queued" }, { status: "dead_letter", error: "deadline passed", finished_at: nowIso });
      await emit(orgId, { agent_key: t.agent_key, task_id: t.id, event_type: "task.dead_letter", level: "error", message: `${t.task_type} missed its deadline` });
    }
  }
  if (settings.workforce_state === "paused") return { skipped: "workforce_paused", ran: 0 };

  const limits = await getLimits(orgId);
  const agents = await store.list("agents", orgId);
  const pausedAgents = new Set(agents.filter((a) => a.paused).map((a) => a.agent_key));
  let ran = 0;
  while (ran < maxTasks) {
    const inFlight = await store.count("agent_tasks", orgId, { status: "running" });
    const slots = Math.max(0, limits.concurrent_jobs - inFlight);
    if (!slots) break;
    const queued = (await store.list("agent_tasks", orgId, { status: "queued" }, { lt: ["run_after", new Date(Date.now() + 1).toISOString()] }))
      .filter((t) => !pausedAgents.has(t.agent_key) && !(settings.emergency_stop && PROCESSING_TYPES.has(t.task_type)))
      .sort((a, b) => b.priority - a.priority || a.created_at.localeCompare(b.created_at));
    if (!queued.length) break;
    const batch: AgentTask[] = [];
    for (const t of queued.slice(0, Math.min(slots, maxTasks - ran))) {
      const claimed = await store.compareAndSet("agent_tasks", orgId, t.id, { status: "queued" }, {
        status: "running", started_at: new Date().toISOString(), lease_expires_at: new Date(Date.now() + LEASE_MS).toISOString(),
      });
      if (claimed) batch.push(claimed);
    }
    if (!batch.length) break;
    ran += batch.length;
    // independent tasks run in parallel, bounded by the concurrency limit
    await Promise.allSettled(batch.map((t) => runTask(orgId, t, settings)));
    // re-promote dependents that just became runnable
    for (const t of await store.list("agent_tasks", orgId, { status: "waiting_dependencies" })) {
      const deps = await Promise.all(t.depends_on.map((id) => store.get("agent_tasks", orgId, id)));
      if (deps.every((d) => d?.status === "succeeded")) await store.compareAndSet("agent_tasks", orgId, t.id, { status: "waiting_dependencies" }, { status: "queued", run_after: new Date().toISOString() });
      else if (deps.some((d) => !d || ["failed", "dead_letter", "cancelled"].includes(d.status))) await store.compareAndSet("agent_tasks", orgId, t.id, { status: "waiting_dependencies" }, { status: "cancelled", error: "a dependency failed or was cancelled", finished_at: new Date().toISOString() });
    }
  }
  return { ran, skipped: settings.emergency_stop ? "emergency_stop_blocks_processing" : null };
}

/** Drain until no runnable work is left (bounded). Used by the worker and by tests. */
export async function drain(orgId: string, maxRounds = 25) {
  let total = 0;
  for (let i = 0; i < maxRounds; i++) {
    const r = await tick(orgId);
    total += r.ran;
    if (!r.ran) break;
  }
  return total;
}

export async function cancelTask(orgId: string, taskId: string, actorId: string) {
  const t = await db().get("agent_tasks", orgId, taskId);
  if (!t) return null;
  if (["succeeded", "cancelled", "dead_letter"].includes(t.status)) return t;
  const out = await db().update("agent_tasks", orgId, taskId, { status: "cancelled", finished_at: new Date().toISOString(), lease_expires_at: null });
  await audit(orgId, { type: "user", id: actorId }, "task.cancel", { table: "agent_tasks", id: taskId });
  await emit(orgId, { agent_key: t.agent_key, task_id: t.id, event_type: "task.cancelled", level: "warn", message: `${t.task_type} cancelled by user` });
  return out;
}
export async function retryTask(orgId: string, taskId: string, actor: { type: "user" | "system"; id: string }) {
  const t = await db().get("agent_tasks", orgId, taskId);
  if (!t || !["dead_letter", "blocked", "failed", "cancelled"].includes(t.status)) return t;
  const out = await db().update("agent_tasks", orgId, taskId, { status: "queued", retry_count: 0, run_after: new Date().toISOString(), error: null, finished_at: null });
  await audit(orgId, actor, "task.retry", { table: "agent_tasks", id: taskId });
  return out;
}
