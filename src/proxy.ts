import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, safeEqual, sessionToken } from "@/lib/auth";

export async function proxy(req: NextRequest) {
  const expected = await sessionToken();
  if (!expected) return NextResponse.next(); // no password configured (local development)
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname.startsWith("/api/auth") || pathname.startsWith("/api/cron") || pathname === "/api/widget") return NextResponse.next();
  const got = req.cookies.get(SESSION_COOKIE)?.value ?? "";
  if (safeEqual(got, expected)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
