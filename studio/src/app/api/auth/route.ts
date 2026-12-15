import { NextResponse } from "next/server";
import { createSession, safeEqual, SESSION_COOKIE } from "@/lib/auth";
import { tryTake } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!tryTake(`login:${ip}`)) return NextResponse.json({ error: "Too many attempts — wait a minute" }, { status: 429 });
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  const pw = process.env.APP_PASSWORD;
  if (!pw) return NextResponse.json({ ok: true });
  if (typeof password !== "string" || !safeEqual(password, pw)) return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  const s = await createSession();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, s.value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: s.maxAge });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
