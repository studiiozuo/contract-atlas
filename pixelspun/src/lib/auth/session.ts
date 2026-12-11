import "server-only";
import { cookies } from "next/headers";
import { authSecret, hmac, safeEqual } from "../crypto";
import { db } from "../db/store";
import type { MemberRole } from "../db/types";

export const SESSION_COOKIE = "ps_session";
const MAX_AGE_S = 60 * 60 * 24 * 14;

export interface Session { userId: string; orgId: string; role: MemberRole; email: string; displayName: string; orgName: string; isDemo: boolean }

export function signSession(userId: string, orgId: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ u: userId, o: orgId, exp: Math.floor(now / 1000) + MAX_AGE_S })).toString("base64url");
  return `${body}.${hmac(body, authSecret())}`;
}
export function verifySessionToken(token: string | undefined, now = Date.now()): { userId: string; orgId: string } | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqual(sig, hmac(body, authSecret()))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString()) as { u: string; o: string; exp: number };
    if (p.exp * 1000 < now) return null;
    return { userId: p.u, orgId: p.o };
  } catch {
    return null;
  }
}

/** Resolve the session and re-check membership on every request (revoked members lose access at once). */
export async function resolveSession(token: string | undefined): Promise<Session | null> {
  const t = verifySessionToken(token);
  if (!t) return null;
  const store = db();
  const [user, org, members] = await Promise.all([store.getGlobal("users", t.userId), store.getGlobal("organizations", t.orgId), store.membershipsForUser(t.userId)]);
  const m = members.find((x) => x.org_id === t.orgId);
  if (!user || !org || !m) return null;
  return { userId: user.id, orgId: org.id, role: m.role, email: user.email, displayName: user.display_name, orgName: org.name, isDemo: org.is_demo };
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  return resolveSession(jar.get(SESSION_COOKIE)?.value);
}

export async function setSessionCookie(userId: string, orgId: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSession(userId, orgId), {
    httpOnly: true,
    sameSite: "lax",
    // Secure in production; COOKIE_SECURE=false only for plain-HTTP local runs (e.g. E2E on 127.0.0.1)
    secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE !== "false" : process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}
export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export const ROLE_RANK: Record<MemberRole, number> = { viewer: 0, operator: 1, admin: 2, owner: 3 };
