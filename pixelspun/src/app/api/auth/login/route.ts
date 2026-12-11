import { signIn } from "@/lib/auth/accounts";
import { setSessionCookie } from "@/lib/auth/session";
import { checkOrigin, errorResponse, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const raw = await req.json().catch(() => ({}));
    // per-account limit (stops password guessing on one account) + per-client limit
    rateLimit(req, "login-acct", 10, 900, String((raw as { email?: unknown }).email ?? "").toLowerCase().slice(0, 254));
    rateLimit(req, "login", 100, 900);
    const { user, orgId } = await signIn(raw);
    await setSessionCookie(user.id, orgId);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
