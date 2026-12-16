import "server-only";
// Persistent task queue helpers for the funding agents (shares the `jobs` table with the runner).
import { db, newId } from "../db";
import type { Job } from "../types";

/** Enqueue unless an identical job (same agent, task and target) is already pending or running. */
export async function enqueueOnce(agentId: string, task: string, input: Record<string, unknown> = {}, delayMs = 0): Promise<Job | null> {
  const key = JSON.stringify({ leadId: input.leadId ?? null, dealId: input.dealId ?? null });
  const jobs = await db.list<Job>("jobs");
  const dup = jobs.find(
    (j) => j.agentId === agentId && j.task === task && (j.status === "pending" || j.status === "running") && JSON.stringify({ leadId: (j.input as Record<string, unknown>)?.leadId ?? null, dealId: (j.input as Record<string, unknown>)?.dealId ?? null }) === key,
  );
  if (dup) return null;
  const job: Job = { id: newId("job_"), agentId, task, input, status: "pending", runAfter: new Date(Date.now() + delayMs).toISOString(), attempts: 0, createdAt: new Date().toISOString() };
  await db.upsert("jobs", job);
  return job;
}
