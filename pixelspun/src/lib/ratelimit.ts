import "server-only";
import { HttpError } from "./http";
// In-process fixed-window limiter for auth endpoints (per IP). Behind multiple
// instances use a shared store; this still blunts single-instance brute force.
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(req: Request, bucket: string, max: number, windowS: number) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
  const k = `${bucket}:${ip}`;
  const now = Date.now();
  const h = hits.get(k);
  if (!h || h.reset < now) hits.set(k, { n: 1, reset: now + windowS * 1000 });
  else if (++h.n > max) throw new HttpError(429, "rate_limited", "Too many attempts — try again later");
  if (hits.size > 10_000) for (const [key, v] of hits) if (v.reset < now) hits.delete(key);
}
