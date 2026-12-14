import { NextResponse, type NextRequest } from "next/server";
import { login } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_TTL_SEC, signSession } from "@/lib/auth-core";
import { audit } from "@/lib/services/events";

const attempts = new Map<string, { n: number; until: number }>();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const a = attempts.get(ip);
  if (a && a.until > Date.now() && a.n >= 8) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  const { email = "", password = "" } = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const user = await login(email, password);
  if (!user) {
    attempts.set(ip, { n: (a && a.until > Date.now() ? a.n : 0) + 1, until: Date.now() + 10 * 60_000 });
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }
  attempts.delete(ip);
  await audit(user.name, "auth.login");
  const res = NextResponse.json({ ok: true, user: { name: user.name, role: user.role } });
  res.cookies.set(SESSION_COOKIE, await signSession(user.id), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL_SEC });
  return res;
}
