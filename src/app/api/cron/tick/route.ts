import { fail, ok } from "@/lib/api";
import { drainQueue, scheduleDue } from "@/lib/agents/runner";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Called by Vercel Cron (see vercel.json) or any scheduler. Vercel sends "Authorization: Bearer $CRON_SECRET".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("CRON_SECRET is not configured", 503);
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return fail("unauthorized", 401);
  const queued = await scheduleDue();
  const drained = await drainQueue(Number(process.env.WORKER_BATCH ?? 10), 240_000);
  return ok({ queued, ...drained });
}
