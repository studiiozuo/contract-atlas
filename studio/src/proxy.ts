import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authEnabled, verifySession } from "@/lib/auth";

const PUBLIC = ["/login", "/api/auth", "/api/cron", "/api/unsubscribe", "/unsubscribe"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!authEnabled()) {
    // No password configured. Allowed for local development only.
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_NO_AUTH !== "1" && !PUBLIC.some((p) => pathname.startsWith(p))) {
      return new NextResponse("APP_PASSWORD is not set. Configure APP_PASSWORD and AUTH_SECRET (see .env.example).", { status: 503 });
    }
    return NextResponse.next();
  }
  if (process.env.NODE_ENV === "production" && (process.env.AUTH_SECRET ?? "").length < 16) {
    return new NextResponse("AUTH_SECRET is missing or shorter than 16 characters. Set a long random value (see .env.example).", { status: 503 });
  }
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(`${p}?`))) return NextResponse.next();
  if (await verifySession(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)"] };
