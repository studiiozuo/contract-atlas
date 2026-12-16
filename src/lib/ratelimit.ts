// Simple token-bucket limiter per upstream host (process-local). Limits are configurable via env:
// RATE_LIMIT_<HOST>=requests_per_minute, e.g. RATE_LIMIT_SAM_GOV=10
const buckets = new Map<string, { tokens: number; last: number; perMin: number }>();
const DEFAULTS: Record<string, number> = { "sam.gov": 10, "usaspending.gov": 60, anthropic: 50, voyage: 60, web: 30, gmail: 60 };

function perMinute(host: string) {
  const env = process.env[`RATE_LIMIT_${host.replace(/[^a-z0-9]/gi, "_").toUpperCase()}`];
  return env ? Number(env) : DEFAULTS[host] ?? 30;
}

export async function take(host: string): Promise<void> {
  const perMin = perMinute(host);
  let b = buckets.get(host);
  if (!b) {
    b = { tokens: perMin, last: Date.now(), perMin };
    buckets.set(host, b);
  }
  for (;;) {
    const now = Date.now();
    b.tokens = Math.min(b.perMin, b.tokens + ((now - b.last) / 60_000) * b.perMin);
    b.last = now;
    if (b.tokens >= 1) {
      b.tokens -= 1;
      return;
    }
    await new Promise((r) => setTimeout(r, Math.ceil(((1 - b!.tokens) / b!.perMin) * 60_000)));
  }
}

export function rateLimitConfig() {
  return Object.keys(DEFAULTS).map((h) => ({ host: h, perMinute: perMinute(h) }));
}
