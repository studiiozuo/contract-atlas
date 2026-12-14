import "server-only";
// Outbound HTTP for channel APIs: per-host rate limiting, retry with exponential backoff on 429/5xx,
// and errors that never include credentials.
const buckets = new Map<string, number[]>();
async function rateLimit(host: string, perMinute: number) {
  const now = Date.now();
  const hits = (buckets.get(host) ?? []).filter((t) => now - t < 60_000);
  if (hits.length >= perMinute) await new Promise((r) => setTimeout(r, 60_000 - (now - hits[0]) + 50));
  hits.push(Date.now());
  buckets.set(host, hits);
}
export class ChannelError extends Error {
  constructor(message: string, public status?: number, public permanent = false) {
    super(message);
  }
}
export async function http<T = unknown>(url: string, init: RequestInit & { perMinute?: number; retries?: number } = {}): Promise<T> {
  const host = new URL(url).host;
  const retries = init.retries ?? 3;
  for (let attempt = 0; ; attempt++) {
    await rateLimit(host, init.perMinute ?? 60);
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
    } catch (e) {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
        continue;
      }
      throw new ChannelError(`Network error contacting ${host}: ${e instanceof Error ? e.message : e}`);
    }
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      const ra = Number(res.headers.get("retry-after"));
      await new Promise((r) => setTimeout(r, Number.isFinite(ra) && ra > 0 ? ra * 1000 : 800 * 2 ** attempt));
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new ChannelError(`${host} responded ${res.status}: ${text.slice(0, 400)}`, res.status, res.status >= 400 && res.status < 500 && res.status !== 429);
    return (text ? JSON.parse(text) : {}) as T;
  }
}
