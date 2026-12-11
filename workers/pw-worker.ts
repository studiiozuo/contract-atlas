// PixelSpun persistent agent worker (Railway / any long-running host; also works on a MacBook).
//   npm run pw:worker
// With REDIS_URL: a BullMQ Worker wakes on each enqueue. Without it: polls the database queue.
// Either way the database jobs table is the source of truth (leases, attempts, idempotency), so a worker that
// crashes mid-task leaves a lease that expires and the job is resumed by the next worker.
import { runJobs } from "@/lib/pw/engine";
import { getSettings } from "@/lib/pw/ops";
import { QUEUE_NAME } from "@/lib/pw/queue";
import { storeFor } from "@/lib/pw/store";
import type { Env } from "@/lib/pw/types";

const POLL_MS = Number(process.env.WORKER_POLL_MS ?? 5000);
const ENVS: Env[] = (process.env.WORKER_ENVS ?? "live,demo").split(",").filter((e): e is Env => e === "live" || e === "demo");
let stopping = false;

async function drain(env: Env) {
  const store = storeFor(env);
  if (env === "live" && !(await getSettings(store)).liveEnabled) return;
  const r = await runJobs(store, Number(process.env.WORKER_BATCH ?? 10), 240_000);
  for (const x of r.results) console.log(new Date().toISOString(), env, x.type, x.ok ? "ok" : `failed: ${x.error}`);
}

async function main() {
  console.log(`[pw-worker] envs=${ENVS.join(",")} redis=${!!process.env.REDIS_URL} poll=${POLL_MS}ms`);
  if (process.env.REDIS_URL) {
    const { Worker } = await import("bullmq");
    const { default: IORedis } = await import("ioredis");
    const w = new Worker(QUEUE_NAME, async (job) => drain((job.data as { env: Env }).env), { connection: new IORedis(process.env.REDIS_URL, { maxRetriesPerRequest: null }), concurrency: 1 });
    w.on("failed", (j, e) => console.error("[pw-worker] bull job failed", j?.id, e.message));
    process.on("SIGTERM", async () => { stopping = true; await w.close(); process.exit(0); });
  } else {
    process.on("SIGTERM", () => { stopping = true; });
  }
  // Safety-net poll (also resumes jobs whose lease expired after a crash).
  while (!stopping) {
    for (const env of ENVS) await drain(env).catch((e) => console.error("[pw-worker]", env, e instanceof Error ? e.message : e));
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}
main();
