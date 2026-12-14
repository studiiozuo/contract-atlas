// Edge-safe session primitives (Web Crypto only) shared by proxy.ts and server code.
// Cookie format: <userId>.<expiresEpochSec>.<hex HMAC-SHA256(userId.exp)>
export const SESSION_COOKIE = "gt_session";
export const SESSION_TTL_SEC = 60 * 60 * 24 * 14;

export function authEnabled() {
  return Boolean(process.env.APP_PASSWORD);
}
function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production" && authEnabled()) throw new Error("AUTH_SECRET must be set in production");
  return s ?? "dev-only-secret-change-me";
}
const enc = new TextEncoder();
async function key(usage: KeyUsage[]) {
  return crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, usage);
}
const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

export async function hmacHex(data: string): Promise<string> {
  return hex(await crypto.subtle.sign("HMAC", await key(["sign"]), enc.encode(data)));
}
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export async function signSession(userId: string, ttlSec = SESSION_TTL_SEC) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  return `${userId}.${exp}.${await hmacHex(`${userId}.${exp}`)}`;
}
export async function verifySession(cookie: string | undefined | null): Promise<string | null> {
  if (!cookie) return null;
  const parts = cookie.split(".");
  if (parts.length !== 3) return null;
  const [uid, exp, sig] = parts;
  if (!/^\d+$/.test(exp) || Number(exp) * 1000 < Date.now()) return null;
  return safeEqual(sig, await hmacHex(`${uid}.${exp}`)) ? uid : null;
}
/** Signed asset URLs: /api/assets/<id>?exp=<sec>&sig=<hmac>. */
export async function signAsset(id: string, ttlSec = 3600) {
  // Expiry is rounded up to the hour so the same asset gets a stable, cacheable URL within the hour.
  const exp = Math.ceil((Math.floor(Date.now() / 1000) + ttlSec) / 3600) * 3600;
  return { exp, sig: (await hmacHex(`asset:${id}:${exp}`)).slice(0, 32) };
}
export async function verifyAssetSig(id: string, exp: string | null, sig: string | null) {
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) * 1000 < Date.now()) return false;
  return safeEqual(sig, (await hmacHex(`asset:${id}:${exp}`)).slice(0, 32));
}
