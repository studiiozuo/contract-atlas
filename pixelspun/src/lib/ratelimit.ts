import "server-only";
import { HttpError } from "./http";
// In-process fixed-window limiter for auth endpoints. The client IP comes from X-Forwarded-For
// ONLY when TRUST_PROXY=1 (i.e. behind a reverse proxy that overwrites it); otherwise the header
// is attacker-controlled and ignored. Behind multiple app instances, use a shared store.
const hits = new Map<string, { n: number; reset: number }>();
function clientIp(req: Request) {
  if (process.env.TRUST_PROXY === "1") {
    const xff = (req.headers.get("x-forwarded-for") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1]; // the address our trusted proxy appended
  }
  return "direct";
}
export function rateLimit(req: Request, bucket: string, max: number, windowS: number, subject = "") {
  const limit = Number(process.env.AUTH_RATE_LIMIT_MULTIPLIER ?? 1) * max;
  const k = `${bucket}:${clientIp(req)}:${subject}`;
  const now = Date.now();
  const h = hits.get(k);
  if (!h || h.reset < now) hits.set(k, { n: 1, reset: now + windowS * 1000 });
  else if (++h.n > limit) throw new HttpError(429, "rate_limited", "Too many attempts — try again later");
  if (hits.size > 10_000) for (const [key, v] of hits) if (v.reset < now) hits.delete(key);
}
