import { clearSessionCookie } from "@/lib/auth/session";
import { checkOrigin, errorResponse, json } from "@/lib/http";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    await clearSessionCookie();
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
