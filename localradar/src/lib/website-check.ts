/**
 * Independent website availability check (does not use Google content beyond the URL
 * the business itself published). The fetched page is untrusted: only a few boolean
 * signals are extracted, and raw page text is never passed to an AI model.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { WebsiteCheck } from "./types";

const MAX_BYTES = 300_000;
const TIMEOUT_MS = 7_000;

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const mapped = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateIp(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http and https URLs are checked");
  if (url.username || url.password) throw new Error("URLs with credentials are not checked");
  if (url.port && !["80", "443", ""].includes(url.port)) throw new Error("Non-standard ports are not checked");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Private hosts are not checked");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) throw new Error("Host resolves to a private address");
  return url;
}

export async function checkWebsite(raw: string): Promise<WebsiteCheck> {
  const checkedAt = new Date().toISOString();
  let url: URL;
  try {
    url = await assertPublicUrl(raw);
  } catch (e) {
    return { url: raw, checkedAt, reachable: false, https: false, error: (e as Error).message, source: "independent-check" };
  }
  const started = Date.now();
  try {
    let current = url;
    let res: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "User-Agent": "LocalRadarSiteCheck/1.0 (+availability check)", Accept: "text/html" },
        cache: "no-store",
      });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        current = await assertPublicUrl(new URL(loc, current).toString());
        continue;
      }
      break;
    }
    if (!res) throw new Error("No response");
    const responseMs = Date.now() - started;
    const html = await readCapped(res);
    const year = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi)].map((m) => Number(m[1])).filter((y) => y > 1995 && y < 2100);
    return {
      url: raw,
      checkedAt,
      reachable: res.status < 400,
      status: res.status,
      https: current.protocol === "https:",
      finalUrl: current.toString(),
      responseMs,
      hasViewport: /<meta[^>]+name=["']?viewport/i.test(html),
      hasTitle: /<title>[^<]{2,}<\/title>/i.test(html),
      copyrightYear: year.length ? Math.max(...year) : undefined,
      source: "independent-check",
    };
  } catch (e) {
    const err = e as Error;
    return {
      url: raw,
      checkedAt,
      reachable: false,
      https: url.protocol === "https:",
      responseMs: Date.now() - started,
      error: err.name === "TimeoutError" ? "Timed out" : err.message.slice(0, 160),
      source: "independent-check",
    };
  }
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks)).slice(0, MAX_BYTES);
}
