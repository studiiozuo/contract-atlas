import "server-only";
// Agent execution and the persistent task queue.
// - Every run is logged (agent_runs), with cost, records created and errors (agent_errors).
// - Paused agents, missing credentials, daily run limits and budgets are checked before work starts.
// - Tasks are retried with exponential backoff up to maxAttempts.
// - A workflow is a chain of tasks: when one step finishes the next is enqueued.
import { db, newId, nowIso } from "../db";
import type { AgentConfig, AgentErrorRow, AgentRun, AgentStatus, AgentTask, ApiUsage } from "../types";
import { AGENTS, agentById, type AgentDef } from "./registry";
import { activity, getAgentConfigs, getSettings, BudgetError } from "../services";
import { aiConfigured } from "../integrations/claude";
import { searchProvider } from "../integrations/search";
import { youtubeConfigured } from "../integrations/youtube";
import { cronMatches } from "../cron";
import { HANDLERS, type AgentContext } from "./handlers";
import { WORKFLOW_STEPS } from "./workflow";

export function missingRequirements(def: AgentDef): string[] {
  const miss: string[] = [];
  if (def.requires.includes("ai") && !aiConfigured()) miss.push("ANTHROPIC_API_KEY");
  if (def.requires.includes("search") && !searchProvider()) miss.push("BRAVE_API_KEY (or ANTHROPIC_API_KEY)");
  if (def.requires.includes("youtube") && !youtubeConfigured()) miss.push("YOUTUBE_API_KEY");
  return miss;
}
export function enhancementsMissing(def: AgentDef): string[] {
  const miss: string[] = [];
  if (def.enhancedBy.includes("ai") && !aiConfigured()) miss.push("ANTHROPIC_API_KEY");
  if (def.enhancedBy.includes("search") && !searchProvider()) miss.push("BRAVE_API_KEY");
  if (def.enhancedBy.includes("youtube") && !youtubeConfigured()) miss.push("YOUTUBE_API_KEY");
  return miss;
}

async function runsToday(agentId: string) {
  const day = nowIso().slice(0, 10);
  return (await db.where<AgentRun>("agent_runs", "agentId", agentId)).filter((r) => r.startedAt.startsWith(day) && r.status !== "skipped").length;
}

export async function runAgent(agentId: string, task: string, input: Record<string, unknown> = {}): Promise<AgentRun> {
  const def = agentById(agentId);
  if (!def) throw new Error(`Unknown agent ${agentId}`);
  const run: AgentRun = { id: newId("run_"), agentId, task, input, status: "running", startedAt: nowIso(), recordsCreated: 0, costUsd: 0, tokensIn: 0, tokensOut: 0, log: [] };
  const log = (level: "info" | "warn" | "error", message: string) => run.log.push({ at: nowIso(), level, message: message.slice(0, 500) });
  const configs = await getAgentConfigs();
  const cfg = configs[agentId];
  const miss = missingRequirements(def);
  const skip = (msg: string) => {
    run.status = "skipped";
    log("warn", msg);
  };
  if (cfg.paused || !cfg.enabled) skip("Agent is paused");
  else if (miss.length) skip(`Offline: missing ${miss.join(", ")}`);
  else if ((await runsToday(agentId)) >= cfg.dailyRunLimit) skip(`Daily run limit reached (${cfg.dailyRunLimit})`);
  if (run.status === "skipped") {
    run.finishedAt = nowIso();
    await db.upsert("agent_runs", run);
    return run;
  }
  if (cfg.stopRequested) await db.upsert<AgentConfig>("agent_configs", { ...cfg, stopRequested: false });
  await db.upsert("agent_runs", run);
  const handler = HANDLERS[agentId]?.[task];
  const usageBefore = (await db.where<ApiUsage>("api_usage", "agentId", agentId)).map((u) => u.id);
  const ctx: AgentContext = {
    run,
    log,
    created: (n = 1) => {
      run.recordsCreated += n;
    },
    batchSize: cfg.batchSize,
    shouldStop: async () => Boolean((await getAgentConfigs())[agentId]?.stopRequested),
  };
  try {
    if (!handler) throw new Error(`Task "${task}" is not implemented for ${def.name}`);
    log("info", `Started ${task}${enhancementsMissing(def).length ? ` (basic mode — add ${enhancementsMissing(def).join(", ")} for AI enhancement)` : ""}`);
    const out = await handler(input, ctx);
    run.summary = out?.summary;
    run.status = (await ctx.shouldStop()) ? "stopped" : out?.awaitingApproval ? "awaiting_approval" : "succeeded";
    log("info", run.summary ?? "Finished");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    run.status = e instanceof BudgetError ? "skipped" : "failed";
    run.error = msg;
    log(e instanceof BudgetError ? "warn" : "error", msg);
    if (!(e instanceof BudgetError)) {
      await db.upsert<AgentErrorRow>("agent_errors", { id: newId("err_"), agentId, runId: run.id, message: msg.slice(0, 1000), at: nowIso() });
      console.error(`[agent ${agentId}/${task}]`, e);
    }
  }
  const usage = (await db.where<ApiUsage>("api_usage", "agentId", agentId)).filter((u) => !usageBefore.includes(u.id) && u.at >= run.startedAt);
  run.costUsd = usage.reduce((s, u) => s + u.costUsd, 0);
  run.finishedAt = nowIso();
  if (cfg.stopRequested || (await getAgentConfigs())[agentId].stopRequested) await db.upsert<AgentConfig>("agent_configs", { ...(await getAgentConfigs())[agentId], stopRequested: false });
  await db.upsert("agent_runs", run);
  await activity("agent", `${def.name}: ${run.status}${run.summary ? ` — ${run.summary}` : run.error ? ` — ${run.error}` : ""}`, { agentId });
  return run;
}

// ------------------------------------------------------------------ queue
export async function enqueue(agentId: string, task: string, input: Record<string, unknown> = {}, opts: { runAfter?: Date; workflowId?: string; maxAttempts?: number } = {}): Promise<AgentTask> {
  const t: AgentTask = { id: newId("task_"), agentId, task, input, status: "pending", runAfter: (opts.runAfter ?? new Date()).toISOString(), attempts: 0, maxAttempts: opts.maxAttempts ?? 3, workflowId: opts.workflowId, createdAt: nowIso() };
  await db.upsert("agent_tasks", t);
  return t;
}

export async function cancelTask(id: string) {
  const t = await db.get<AgentTask>("agent_tasks", id);
  if (t && (t.status === "pending" || t.status === "running")) await db.upsert("agent_tasks", { ...t, status: "cancelled" as const });
}

/** Processes due tasks until `maxTasks` or the deadline. Safe to call concurrently-ish: each task is claimed first. */
export async function drainQueue(maxTasks = 5, deadlineMs = 50_000): Promise<{ processed: number; failed: number }> {
  const start = Date.now();
  let processed = 0;
  let failed = 0;
  const all = await db.list<AgentTask>("agent_tasks");
  for (const t of all.filter((t) => t.status === "running" && Date.now() - new Date(t.runAfter).getTime() > 15 * 60_000)) await db.upsert("agent_tasks", { ...t, status: "pending" as const });
  const due = all.filter((t) => t.status === "pending" && new Date(t.runAfter) <= new Date()).sort((a, b) => a.runAfter.localeCompare(b.runAfter) || a.createdAt.localeCompare(b.createdAt));
  for (const t of due.slice(0, maxTasks)) {
    if (Date.now() - start > deadlineMs) break;
    const fresh = await db.get<AgentTask>("agent_tasks", t.id);
    if (!fresh || fresh.status !== "pending") continue;
    await db.upsert("agent_tasks", { ...fresh, status: "running" as const, attempts: fresh.attempts + 1, runAfter: nowIso() });
    const run = await runAgent(t.agentId, t.task, t.input ?? {});
    const ok = run.status !== "failed";
    const retry = !ok && fresh.attempts + 1 < fresh.maxAttempts;
    await db.upsert<AgentTask>("agent_tasks", {
      ...fresh,
      attempts: fresh.attempts + 1,
      runId: run.id,
      status: ok ? "done" : retry ? "pending" : "failed",
      lastError: run.error,
      runAfter: retry ? new Date(Date.now() + 2 ** (fresh.attempts + 1) * 60_000).toISOString() : fresh.runAfter,
    });
    if (ok && t.workflowId) await advanceWorkflow(t);
    processed++;
    if (!ok) failed++;
  }
  const cutoff = Date.now() - 14 * 86_400_000;
  for (const t of all) if (["done", "failed", "cancelled"].includes(t.status) && new Date(t.createdAt).getTime() < cutoff) await db.remove("agent_tasks", t.id);
  return { processed, failed };
}

// ------------------------------------------------------------------ daily workflow
export async function startWorkflow(trigger: "manual" | "schedule", slot?: string): Promise<string> {
  const workflowId = newId("wf_");
  const step = WORKFLOW_STEPS[0];
  await enqueue(step.agentId, step.task, { ...step.input, step: 0, trigger, slot }, { workflowId });
  await activity("agent", `Daily workflow started (${trigger})`, { agentId: "cio" });
  return workflowId;
}

async function advanceWorkflow(t: AgentTask) {
  const i = Number((t.input as { step?: number })?.step ?? -1) + 1;
  const next = WORKFLOW_STEPS[i];
  if (!next) {
    await activity("agent", "Daily workflow completed", { agentId: "cio" });
    return;
  }
  await enqueue(next.agentId, next.task, { ...next.input, step: i, trigger: (t.input as { trigger?: string })?.trigger }, { workflowId: t.workflowId });
}

/**
 * Scheduler tick: queues the daily workflow when its cron slot fell within the look-back window —
 * but only after the operator has approved recurring paid workflows in Settings.
 */
export async function scheduleDue(now = new Date(), windowMinutes = Number(process.env.CRON_WINDOW_MINUTES ?? 1440)): Promise<string[]> {
  const settings = await getSettings();
  const queued: string[] = [];
  if (!settings.workflowApproved) return queued;
  const tasks = await db.list<AgentTask>("agent_tasks");
  for (let m = 0; m < windowMinutes; m++) {
    const t = new Date(now.getTime() - m * 60_000);
    if (!cronMatches(settings.workflowSchedule, t)) continue;
    const slot = t.toISOString().slice(0, 16);
    if (!tasks.some((x) => (x.input as { slot?: string } | undefined)?.slot === slot)) {
      await startWorkflow("schedule", slot);
      queued.push(`workflow@${slot}`);
    }
    break;
  }
  const configs = await getAgentConfigs();
  for (const def of AGENTS) {
    const cfg = configs[def.id];
    if (!cfg.schedule || cfg.paused || !cfg.enabled) continue;
    for (let m = 0; m < windowMinutes; m++) {
      const t = new Date(now.getTime() - m * 60_000);
      if (!cronMatches(cfg.schedule, t)) continue;
      const slot = t.toISOString().slice(0, 16);
      if (!tasks.some((x) => x.agentId === def.id && (x.input as { slot?: string } | undefined)?.slot === slot)) {
        await enqueue(def.id, def.tasks[0].id, { slot, scheduled: true });
        queued.push(`${def.id}@${slot}`);
      }
      break;
    }
  }
  return queued;
}

// ------------------------------------------------------------------ status for the Operations Center
export interface AgentCard {
  def: AgentDef;
  config: AgentConfig;
  status: AgentStatus;
  assignment: string;
  tasksCompleted: number;
  recordsGenerated: number;
  costUsd: number;
  costMonthUsd: number;
  errorCount: number;
  lastRun?: AgentRun;
  nextScheduled?: string;
  pending: number;
  missing: string[];
  enhancements: string[];
}

export async function agentCards(): Promise<AgentCard[]> {
  const [configs, runs, tasks, errors, usage, settings] = await Promise.all([
    getAgentConfigs(), db.list<AgentRun>("agent_runs"), db.list<AgentTask>("agent_tasks"), db.list<AgentErrorRow>("agent_errors"), db.list<ApiUsage>("api_usage"), getSettings(),
  ]);
  const month = nowIso().slice(0, 7);
  return AGENTS.map((def) => {
    const cfg = configs[def.id];
    const mine = runs.filter((r) => r.agentId === def.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const pend = tasks.filter((t) => t.agentId === def.id && (t.status === "pending" || t.status === "running"));
    const running = mine.find((r) => r.status === "running" && Date.now() - new Date(r.startedAt).getTime() < 15 * 60_000);
    const last = mine.find((r) => r.status !== "running") ?? mine[0];
    const missing = missingRequirements(def);
    let status: AgentStatus = "active";
    if (missing.length) status = "offline";
    else if (cfg.paused || !cfg.enabled) status = "paused";
    else if (running) status = def.kind === "research" ? "researching" : "processing";
    else if (last?.status === "awaiting_approval") status = "awaiting_approval";
    else if (last?.status === "failed") status = "error";
    else if (pend.length) status = "active";
    else if (last?.status === "succeeded") status = "completed";
    const assignment = running ? `${running.task}${running.input && Object.keys(running.input).length ? "" : ""}` : pend[0] ? `Queued: ${pend[0].task}` : "Idle";
    let nextScheduled: string | undefined;
    const sched = def.id === "cio" && settings.workflowApproved ? settings.workflowSchedule : cfg.schedule;
    if (sched && (def.id !== "cio" || settings.workflowApproved)) {
      const t = new Date();
      t.setUTCSeconds(0, 0);
      for (let m = 1; m <= 60 * 24 * 8; m++) {
        const c = new Date(t.getTime() + m * 60_000);
        if (cronMatches(sched, c)) {
          nextScheduled = c.toISOString();
          break;
        }
      }
    }
    if (!nextScheduled && pend[0]) nextScheduled = pend[0].runAfter;
    const u = usage.filter((x) => x.agentId === def.id);
    return {
      def, config: cfg, status, assignment,
      tasksCompleted: mine.filter((r) => r.status === "succeeded" || r.status === "awaiting_approval").length,
      recordsGenerated: mine.reduce((s, r) => s + r.recordsCreated, 0),
      costUsd: u.reduce((s, x) => s + x.costUsd, 0),
      costMonthUsd: u.filter((x) => x.at.startsWith(month)).reduce((s, x) => s + x.costUsd, 0),
      errorCount: errors.filter((e) => e.agentId === def.id).length,
      lastRun: running ?? last,
      nextScheduled,
      pending: pend.length,
      missing,
      enhancements: enhancementsMissing(def),
    };
  });
}
