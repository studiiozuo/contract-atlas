#!/usr/bin/env node
// Scheduled worker for hosts without Vercel Cron (a VPS, Railway, Render, a home server…).
// Calls the authenticated tick endpoint on an interval: due schedules are queued (only if the operator
// approved the recurring workflow) and the task queue is drained with retries.
//
//   APP_URL=https://studio.example.com CRON_SECRET=... node scripts/worker.mjs
//   WORKER_INTERVAL_MINUTES=10 (default) · WORKER_ONCE=1 to run a single tick (e.g. from system cron)

const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const secret = process.env.CRON_SECRET;
const minutes = Math.max(1, Number(process.env.WORKER_INTERVAL_MINUTES ?? 10));
if (!secret) {
  console.error("CRON_SECRET is required");
  process.exit(1);
}

async function tick() {
  const started = Date.now();
  try {
    const r = await fetch(`${base}/api/cron/tick`, { headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(310_000) });
    const body = await r.text();
    console.log(new Date().toISOString(), r.status, body.slice(0, 300), `${Math.round((Date.now() - started) / 1000)}s`);
  } catch (e) {
    console.error(new Date().toISOString(), "tick failed:", e instanceof Error ? e.message : e);
  }
}

await tick();
if (process.env.WORKER_ONCE !== "1") {
  console.log(`worker: ticking ${base} every ${minutes} min`);
  setInterval(tick, minutes * 60_000);
}
