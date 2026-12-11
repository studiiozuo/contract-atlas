import { signUp } from "@/lib/auth/accounts";
import { setSessionCookie } from "@/lib/auth/session";
import { checkOrigin, errorResponse, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    rateLimit(req, "signup", 10, 3600);
    const { user, orgId } = await signUp(await req.json());
    await setSessionCookie(user.id, orgId);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
