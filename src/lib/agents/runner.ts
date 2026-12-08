import "server-only";
// Agent execution: budget checks, status, logs, token/cost accounting and error capture for every run.
// Jobs are persisted in the `jobs` collection so scheduled work survives restarts; a worker
// (Vercel Cron -> /api/cron/worker, or `npm run worker` locally) drains the queue.
import { db, newId } from "../db";
import type { AgentRun, Job } from "../types";
import { agentById, AGENTS } from "./registry";
import { getAgentConfigs, getSettings, monthSpend } from "../services";
import { HANDLERS, type AgentContext } from "./handlers";
import { aiConfigured } from "../ai/claude";
import { samConfigured } from "../sources/sam";
import { cronMatches } from "../cron";

export function missingRequirements(agentId: string): string[] {
  const def = agentById(agentId);
  if (!def) return ["unknown agent"];
  const miss: string[] = [];
  if (def.requires.includes("ai") && !aiConfigured()) miss.push("ANTHROPIC_API_KEY");
  if (def.requires.includes("sam") && !samConfigured()) miss.push("SAM_GOV_API_KEY");
  if (def.requires.includes("usaspending") && process.env.USASPENDING_DISABLED === "1") miss.push("USAspending access");
  return miss;
}

export async function runAgent(agentId: string, task: string, input: Record<string, unknown> = {}): Promise<AgentRun> {
  const def = agentById(agentId);
  if (!def) throw new Error(`Unknown agent ${agentId}`);
  const run: AgentRun = {
    id: newId("run_"),
    agentId,
    task,
    input,
    status: "running",
    startedAt: new Date().toISOString(),
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    findings: 0,
    log: [],
  };
  const log = (level: "info" | "warn" | "error", message: string) => run.log.push({ at: new Date().toISOString(), level, message });

  const configs = await getAgentConfigs();
  const cfg = configs[agentId];
  const miss = missingRequirements(agentId);
  if (cfg.paused || !cfg.enabled) {
    run.status = "skipped";
    log("warn", "Agent is paused");
  } else if (miss.length) {
    run.status = "skipped";
    log("warn", `Not connected: missing ${miss.join(", ")}`);
  } else if (def.requires.includes("ai")) {
    const [agentSpend, totalSpend, settings] = await Promise.all([monthSpend(agentId), monthSpend(), getSettings()]);
    if (agentSpend >= cfg.monthlyBudgetUsd) {
      run.status = "skipped";
      log("warn", `Monthly agent budget reached ($${agentSpend.toFixed(2)} of $${cfg.monthlyBudgetUsd})`);
    } else if (totalSpend >= settings.aiMonthlyBudgetUsd) {
      run.status = "skipped";
      log("warn", `Global AI budget reached ($${totalSpend.toFixed(2)} of $${settings.aiMonthlyBudgetUsd})`);
    }
  }
  if (run.status === "skipped") {
    run.finishedAt = new Date().toISOString();
    await db.upsert("agent_runs", run);
    return run;
  }

  await db.upsert("agent_runs", run); // visible as running in the Agent Center
  const handler = HANDLERS[agentId]?.[task];
  const ctx: AgentContext = {
    run,
    log,
    track: (u) => {
      run.inputTokens += u.inputTokens;
      run.outputTokens += u.outputTokens;
      run.costUsd += u.costUsd;
    },
    finding: () => {
      run.findings += 1;
    },
  };
  try {
    if (!handler) throw new Error(`Task "${task}" is not implemented for ${def.name}`);
    log("info", `Started ${task}`);
    const out = await handler(input, ctx);
    run.output = out?.output;
    run.status = out?.awaitingApproval ? "awaiting_approval" : "succeeded";
    log("info", "Finished");
  } catch (e) {
    run.status = "failed";
    run.error = e instanceof Error ? e.message : String(e);
    log("error", run.error);
    console.error(`[agent ${agentId}/${task}]`, e);
  }
  run.finishedAt = new Date().toISOString();
  await db.upsert("agent_runs", run);
  return run;
}

// ------------------------------------------------------------------ queue
export async function enqueue(agentId: string, task: string, input?: Record<string, unknown>, runAfter = new Date()): Promise<Job> {
  const job: Job = { id: newId("job_"), agentId, task, input, status: "pending", runAfter: runAfter.toISOString(), attempts: 0, createdAt: new Date().toISOString() };
  await db.upsert("jobs", job);
  return job;
}

/** Process due jobs. Safe to call repeatedly; each job is claimed before running. */
export async function drainQueue(maxJobs = 5, deadlineMs = 50_000): Promise<{ processed: number; failed: number }> {
  const start = Date.now();
  let processed = 0;
  let failed = 0;
  const jobs = (await db.list<Job>("jobs"))
    .filter((j) => j.status === "pending" && new Date(j.runAfter) <= new Date())
    .sort((a, b) => a.runAfter.localeCompare(b.runAfter));
  // recover jobs stuck in "running" for over 15 minutes (crashed worker)
  for (const j of (await db.list<Job>("jobs")).filter((j) => j.status === "running" && Date.now() - new Date(j.runAfter).getTime() > 15 * 60_000)) {
    await db.upsert("jobs", { ...j, status: "pending" as const });
  }
  for (const job of jobs.slice(0, maxJobs)) {
    if (Date.now() - start > deadlineMs) break;
    await db.upsert("jobs", { ...job, status: "running", attempts: job.attempts + 1, runAfter: new Date().toISOString() });
    const run = await runAgent(job.agentId, job.task, (job.input as Record<string, unknown>) ?? {});
    const ok = run.status !== "failed";
    const retry = !ok && job.attempts + 1 < 3;
    await db.upsert("jobs", {
      ...job,
      attempts: job.attempts + 1,
      runId: run.id,
      status: ok ? "done" : retry ? "pending" : "failed",
      lastError: run.error,
      runAfter: retry ? new Date(Date.now() + 2 ** (job.attempts + 1) * 60_000).toISOString() : job.runAfter,
    });
    processed++;
    if (!ok) failed++;
  }
  // prune finished jobs older than 14 days
  const cutoff = Date.now() - 14 * 86_400_000;
  for (const j of await db.list<Job>("jobs")) if ((j.status === "done" || j.status === "failed") && new Date(j.createdAt).getTime() < cutoff) await db.remove("jobs", j.id);
  return { processed, failed };
}

/**
 * Called by the scheduler: enqueue each agent's most recent scheduled slot within the look-back window,
 * unless that slot was already queued. The default window is 24h so a once-a-day tick (Vercel Hobby)
 * still catches every schedule; frequent ticks are safe because slots are de-duplicated.
 * Due agents are enqueued in schedule order (e.g. scouts before the daily report).
 */
export async function scheduleDue(now = new Date(), windowMinutes = Number(process.env.CRON_WINDOW_MINUTES ?? 1440)): Promise<string[]> {
  const configs = await getAgentConfigs();
  const existing = await db.list<Job>("jobs");
  const due: { agentId: string; task: string; slot: string }[] = [];
  for (const def of AGENTS) {
    const cfg = configs[def.id];
    if (!cfg.schedule || cfg.paused || !cfg.enabled) continue;
    for (let m = 0; m < windowMinutes; m++) {
      const t = new Date(now.getTime() - m * 60_000);
      if (!cronMatches(cfg.schedule, t)) continue;
      const slot = t.toISOString().slice(0, 16);
      if (!existing.some((j) => j.agentId === def.id && (j.input as { slot?: string } | undefined)?.slot === slot)) due.push({ agentId: def.id, task: def.tasks[0].id, slot });
      break;
    }
  }
  due.sort((a, b) => a.slot.localeCompare(b.slot));
  for (const d of due) await enqueue(d.agentId, d.task, { slot: d.slot, scheduled: true });
  return due.map((d) => `${d.agentId}@${d.slot}`);
}
