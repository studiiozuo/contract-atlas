#!/usr/bin/env node
// Background worker for self-hosted deployments (a VPS, Railway, Fly, a home server…). It drives the same
// scheduler + task queue as Vercel Cron by calling the app's protected tick endpoint every minute, so scheduled
// agent shifts (morning / afternoon / all-day / evening) run without any Claude Code session open.
//
//   APP_URL=https://your-app.example.com CRON_SECRET=… npm run worker
//
// Env: APP_URL (default http://localhost:3100), CRON_SECRET (required in production), WORKER_INTERVAL_SEC (60).
const base = (process.env.APP_URL ?? "http://localhost:3100").replace(/\/$/, "");
const secret = process.env.CRON_SECRET ?? "";
const every = Math.max(15, Number(process.env.WORKER_INTERVAL_SEC ?? 60)) * 1000;
let stopping = false;
let failures = 0;

async function tick() {
  const started = Date.now();
  try {
    const res = await fetch(`${base}/api/cron/tick`, { method: "POST", headers: secret ? { authorization: `Bearer ${secret}` } : {}, signal: AbortSignal.timeout(310_000) });
    const body = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.slice(0, 300)}`);
    failures = 0;
    const j = JSON.parse(body);
    console.log(`[worker] ${new Date().toISOString()} queued=${Array.isArray(j.queued) ? j.queued.length : j.queued ?? 0} processed=${j.processed ?? 0} (${Date.now() - started}ms)`);
  } catch (e) {
    failures++;
    console.error(`[worker] tick failed (${failures}):`, e instanceof Error ? e.message : e);
  }
}

async function loop() {
  console.log(`[worker] driving ${base}/api/cron/tick every ${every / 1000}s`);
  while (!stopping) {
    await tick();
    // exponential backoff on repeated failures, capped at 10 minutes
    const wait = failures ? Math.min(600_000, every * 2 ** Math.min(failures, 4)) : every;
    await new Promise((r) => setTimeout(r, wait));
  }
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { stopping = true; console.log("[worker] stopping after current tick"); setTimeout(() => process.exit(0), 1000).unref(); });
loop();
