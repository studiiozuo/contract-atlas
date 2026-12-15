import { fail, ok } from "@/lib/api";
import { drainQueue, scheduleDue } from "@/lib/agents/runner";
import { safeEqual } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Called by Vercel Cron (vercel.json) or any scheduler with "Authorization: Bearer $CRON_SECRET".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("CRON_SECRET is not configured", 503);
  if (!safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return fail("unauthorized", 401);
  const queued = await scheduleDue();
  const drained = await drainQueue(Number(process.env.WORKER_BATCH ?? 15), 270_000);
  return ok({ queued, ...drained });
}
