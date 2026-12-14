import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, authEnabled, verifySession } from "./lib/auth-core";

// Public paths: login, auth API, signed assets (signature checked in the route), cron (bearer checked in the route),
// channel webhooks (HMAC checked in the route) and token-based review (token checked server-side on every call).
const PUBLIC = [/^\/login/, /^\/api\/auth\//, /^\/api\/assets\/[^/]+$/, /^\/api\/cron\//, /^\/api\/webhooks\//, /^\/api\/review/, /^\/review/, /^\/api\/health$/];

export async function proxy(req: NextRequest) {
  const res = NextResponse.next();
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  const { pathname, searchParams } = req.nextUrl;
  // Links that carry an approval token must never leak it through the Referer header.
  res.headers.set("Referrer-Policy", searchParams.has("t") ? "no-referrer" : "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  if (process.env.NODE_ENV === "production") res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  if (!authEnabled()) return res;
  if (PUBLIC.some((r) => r.test(pathname))) return res;
  // A design approval link may carry a review token; the page validates it server-side and never auto-approves.
  if (/^\/designs\/[^/]+\/(approve|preview)$/.test(pathname) && searchParams.get("t")) return res;
  if (await verifySession(req.cookies.get(SESSION_COOKIE)?.value)) return res;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const login = new URL("/login", req.url);
  login.searchParams.set("next", pathname + req.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|fonts/).*)"],
};
