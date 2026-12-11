import { safeEqual } from "@/lib/crypto";
import { scheduleDue } from "@/lib/controls";
import { db } from "@/lib/db/store";
import { json } from "@/lib/http";
import { tick } from "@/lib/orchestrator/queue";

// Scheduler entrypoint for platforms without a long-running worker (e.g. Vercel Cron).
// Bounded: one tick per org with queued work, max 5 tasks each.
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || secret.length < 16 || !safeEqual(got, secret)) return json({ error: "unauthorized" }, 401);
  const store = db();
  const scheduled: Record<string, string[]> = {};
  for (const org of await store.listOrgIds()) {
    const q = await scheduleDue(org);
    if (q.length) scheduled[org] = q;
  }
  const ticks: Record<string, unknown> = {};
  for (const org of await store.orgsWithQueuedTasks()) ticks[org] = await tick(org, { maxTasks: 5 });
  return json({ scheduled, ticks });
}
export const GET = handle;
export const POST = handle;
