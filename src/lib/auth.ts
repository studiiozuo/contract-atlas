// Single-founder access gate. When APP_PASSWORD is set, every page and API route (except /login,
// /api/auth, and the cron and widget endpoints, which have their own secrets) requires a session cookie.
// For multi-user deployments replace this with Supabase Auth.
export const SESSION_COOKIE = "ca_session";

export async function sessionToken(): Promise<string | null> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return null;
  const secret = process.env.AUTH_SECRET ?? "contract-atlas";
  const data = new TextEncoder().encode(`${pw}:${secret}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
