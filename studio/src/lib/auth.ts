// Single-operator authentication. When APP_PASSWORD is set every page and API route except /login,
// /api/auth, /api/unsubscribe and the cron endpoint requires a signed, expiring session cookie.
// Works in the Edge-compatible proxy (Web Crypto only).
export const SESSION_COOKIE = "studio_session";
const TTL_SECONDS = 60 * 60 * 24 * 14;

const enc = new TextEncoder();
async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}
function secret() {
  // The password is mixed in so changing it invalidates every session.
  return `${process.env.AUTH_SECRET ?? "dev-only-secret"}:${process.env.APP_PASSWORD ?? ""}`;
}
export const authEnabled = () => Boolean(process.env.APP_PASSWORD);

export async function createSession(): Promise<{ value: string; maxAge: number }> {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  return { value: `${exp}.${await hmac(secret(), `session:${exp}`)}`, maxAge: TTL_SECONDS };
}

export async function verifySession(value: string | undefined): Promise<boolean> {
  if (!value) return false;
  const [expStr, sig] = value.split(".");
  const exp = Number(expStr);
  if (!exp || !sig || exp < Date.now() / 1000) return false;
  return safeEqual(sig, await hmac(secret(), `session:${exp}`));
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Signed, non-expiring token for unsubscribe links (value = email address). */
export async function signToken(purpose: string, value: string): Promise<string> {
  const sig = await hmac(`${process.env.AUTH_SECRET ?? "dev-only-secret"}:${purpose}`, value);
  return `${Buffer.from(value).toString("base64url")}.${sig.slice(0, 32)}`;
}
export async function readToken(purpose: string, token: string): Promise<string | null> {
  const [b64, sig] = token.split(".");
  if (!b64 || !sig) return null;
  let value: string;
  try {
    value = Buffer.from(b64, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expected = (await hmac(`${process.env.AUTH_SECRET ?? "dev-only-secret"}:${purpose}`, value)).slice(0, 32);
  return safeEqual(sig, expected) ? value : null;
}
