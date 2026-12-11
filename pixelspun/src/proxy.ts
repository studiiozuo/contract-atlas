import { NextResponse, type NextRequest } from "next/server";

// Optimistic gate only (cookie presence). Every page and API route re-verifies the signed
// session and org membership server-side — this just avoids rendering the app shell to strangers.
const PUBLIC = ["/login", "/signup", "/api/auth/", "/api/cron/", "/api/health", "/manifest.webmanifest", "/sw.js", "/offline.html"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (req.cookies.has("ps_session")) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized", message: "Sign in required" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

// /api/sources/upload is excluded: Proxy buffers request bodies (10 MB default), which would truncate
// streamed video uploads. That route authenticates itself via route().
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|api/sources/upload|.*\\.png$|.*\\.svg$).*)"] };
