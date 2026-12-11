import { signIn } from "@/lib/auth/accounts";
import { setSessionCookie } from "@/lib/auth/session";
import { checkOrigin, errorResponse, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    rateLimit(req, "login", 20, 900);
    const { user, orgId } = await signIn(await req.json());
    await setSessionCookie(user.id, orgId);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
