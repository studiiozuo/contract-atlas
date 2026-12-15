// Per-host token buckets (process-local). Override with RATE_LIMIT_<HOST>=requests_per_minute.
const buckets = new Map<string, { tokens: number; last: number; perMin: number }>();
const DEFAULTS: Record<string, number> = { anthropic: 40, brave: 50, web: 20, youtube: 60, resend: 30, login: 10 };

function perMinute(host: string) {
  const env = process.env[`RATE_LIMIT_${host.toUpperCase()}`];
  return env ? Number(env) : DEFAULTS[host] ?? 30;
}

/** Waits until a request to `host` is allowed. */
export async function take(host: string): Promise<void> {
  for (;;) {
    if (tryTake(host)) return;
    const b = buckets.get(host)!;
    await new Promise((r) => setTimeout(r, Math.ceil(((1 - b.tokens) / b.perMin) * 60_000)));
  }
}

/** Non-blocking variant for inbound rate limiting (e.g. login attempts per IP). */
export function tryTake(host: string): boolean {
  let b = buckets.get(host);
  const perMin = perMinute(host.split(":")[0]);
  if (!b) buckets.set(host, (b = { tokens: perMin, last: Date.now(), perMin }));
  const now = Date.now();
  b.tokens = Math.min(b.perMin, b.tokens + ((now - b.last) / 60_000) * b.perMin);
  b.last = now;
  if (b.tokens >= 1) {
    b.tokens -= 1;
    return true;
  }
  return false;
}
