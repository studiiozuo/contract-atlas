import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/auth-core";
import { drain, scheduleDue, pruneTasks } from "@/lib/agents";
import { rememberOrigin } from "@/lib/services/commerce";

export const maxDuration = 300;

/** Scheduler entry point (Vercel Cron / external cron). Enqueues due scheduled agent tasks, then drains the queue. */
async function tick(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (process.env.NODE_ENV === "production" && !secret) return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  if (secret && !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (process.env.APP_URL) await rememberOrigin(process.env.APP_URL);
  const queued = await scheduleDue();
  const { processed } = await drain({ deadlineMs: 240_000, maxTasks: 200 });
  await pruneTasks();
  return NextResponse.json({ ok: true, queued, processed, at: new Date().toISOString() });
}
export const GET = tick;
export const POST = tick;
