#!/usr/bin/env node
// PixelSpun worker: drives the durable task queue by calling the app's cron endpoint on an interval.
// Work state lives in the database (agent_tasks), so the worker is stateless and safe to restart;
// expired leases are recovered by the queue. Bounded per tick (see /api/cron/tick).
const base = (process.env.APP_URL ?? "http://localhost:3100").replace(/\/$/, "");
const secret = process.env.CRON_SECRET;
const interval = Math.max(1000, Number(process.env.WORKER_INTERVAL_MS ?? 5000));
if (!secret || secret.length < 16) {
  console.error("[worker] CRON_SECRET (>=16 chars) is required");
  process.exit(1);
}
let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { stopping = true; console.log(`[worker] ${sig} — finishing current tick`); });

let failures = 0;
while (!stopping) {
  const started = Date.now();
  try {
    const res = await fetch(`${base}/api/cron/tick`, { method: "POST", headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(15 * 60_000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`HTTP ${res.status} ${JSON.stringify(body)}`);
    failures = 0;
    const ran = Object.values(body.ticks ?? {}).reduce((a, t) => a + (t?.ran ?? 0), 0);
    if (ran || Object.keys(body.scheduled ?? {}).length) console.log(`[worker] ${new Date().toISOString()} ran=${ran} scheduled=${JSON.stringify(body.scheduled)}`);
  } catch (e) {
    failures++;
    console.error(`[worker] tick failed (${failures}): ${e.message}`);
  }
  const backoff = failures ? Math.min(60_000, interval * 2 ** Math.min(failures, 4)) : interval;
  const wait = Math.max(0, backoff - (Date.now() - started));
  await new Promise((r) => setTimeout(r, wait));
}
console.log("[worker] stopped");
