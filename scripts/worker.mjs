#!/usr/bin/env node
// Local / self-hosted scheduler: calls the same endpoint Vercel Cron calls.
// Usage: CRON_SECRET=... APP_URL=http://localhost:3000 npm run worker
const url = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "") + "/api/cron/tick";
const secret = process.env.CRON_SECRET;
const everyMin = Number(process.env.WORKER_INTERVAL_MINUTES ?? 5);
if (!secret) {
  console.error("CRON_SECRET is required (same value the app uses).");
  process.exit(1);
}
async function tick() {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${secret}` } });
    const j = await r.json().catch(() => ({}));
    console.log(new Date().toISOString(), r.status, JSON.stringify(j), `${Date.now() - t0}ms`);
  } catch (e) {
    console.error(new Date().toISOString(), "tick failed:", e instanceof Error ? e.message : e);
  }
}
console.log(`Worker: ${url} every ${everyMin} min`);
await tick();
setInterval(tick, everyMin * 60_000);
