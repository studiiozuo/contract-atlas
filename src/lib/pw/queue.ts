import "server-only";
// Durable task queue.
// Source of truth: the `jobs` collection (idempotency key, attempts, lease). A job whose worker dies keeps its
// lease until it expires, then becomes claimable again — interrupted tasks resume safely.
// Dispatch: when REDIS_URL is set, every enqueue is mirrored to BullMQ (jobId = idempotency key, which BullMQ
// de-duplicates) so the Railway worker wakes immediately. Without Redis, workers poll the DB queue.
import type { Queue } from "bullmq";
import { newId, nowIso, type PwStore } from "./store";
import type { Env, Job } from "./types";

export const QUEUE_NAME = "pixelspun-agents";
export const LEASE_SECONDS = 300;

let bull: Queue | null | undefined;
async function bullQueue(): Promise<Queue | null> {
  if (bull !== undefined) return bull;
  if (!process.env.REDIS_URL) return (bull = null);
  const { Queue } = await import("bullmq");
  const { default: IORedis } = await import("ioredis");
  bull = new Queue(QUEUE_NAME, { connection: new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null }) });
  return bull;
}
export const redisConfigured = () => !!process.env.REDIS_URL;

/** Enqueue once per idempotency key. Returns the existing job if one with the same key exists. */
export async function enqueue(store: PwStore, type: Job["type"], payload: Record<string, string>, idempotencyKey: string, opts: { maxAttempts?: number; delayMs?: number } = {}): Promise<{ job: Job; created: boolean }> {
  const existing = (await store.list<Job>("jobs")).find((j) => j.idempotencyKey === idempotencyKey && j.status !== "dead" && j.status !== "failed");
  if (existing) return { job: existing, created: false };
  const job: Job = {
    id: newId("job_"),
    type,
    payload,
    idempotencyKey,
    status: "queued",
    attempts: 0,
    maxAttempts: opts.maxAttempts ?? 3,
    runAfter: new Date(Date.now() + (opts.delayMs ?? 0)).toISOString(),
    createdAt: nowIso(),
  };
  await store.upsert("jobs", job);
  try {
    const q = await bullQueue();
    await q?.add(type, { env: store.env, jobId: job.id }, { jobId: `${store.env}:${idempotencyKey}`.replace(/:/g, "_"), delay: opts.delayMs, removeOnComplete: 1000, removeOnFail: 1000 });
  } catch (e) {
    console.warn("[queue] BullMQ dispatch failed; DB queue still holds the job:", e instanceof Error ? e.message : e);
  }
  return { job, created: true };
}

export async function completeJob(store: PwStore, job: Job) {
  await store.upsert("jobs", { ...job, status: "succeeded", leaseUntil: undefined, finishedAt: nowIso() });
}

/** Failure with exponential backoff; after maxAttempts the job is dead-lettered. */
export async function failJob(store: PwStore, job: Job, error: string, retryable = true) {
  const dead = !retryable || job.attempts >= job.maxAttempts;
  const backoff = Math.min(15 * 60_000, 5_000 * 2 ** (job.attempts - 1));
  await store.upsert("jobs", {
    ...job,
    status: dead ? "dead" : "queued",
    lastError: error.slice(0, 500),
    leaseUntil: undefined,
    runAfter: new Date(Date.now() + backoff).toISOString(),
    finishedAt: dead ? nowIso() : undefined,
  });
  return dead;
}

export async function queueStats(store: PwStore) {
  const jobs = await store.list<Job>("jobs");
  const by = (s: Job["status"]) => jobs.filter((j) => j.status === s).length;
  return { queued: by("queued"), leased: by("leased"), succeeded: by("succeeded"), dead: by("dead"), redis: redisConfigured() };
}

export type { Env };
