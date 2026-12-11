import { z } from "zod";
import { setSessionCookie } from "@/lib/auth/session";
import { db } from "@/lib/db/store";
import { body, HttpError, route } from "@/lib/http";

export const POST = route("viewer", async (req, s) => {
  const { org_id } = await body(req, z.object({ org_id: z.string().uuid() }));
  const m = (await db().membershipsForUser(s.userId)).find((x) => x.org_id === org_id);
  if (!m) throw new HttpError(403, "not_member", "You are not a member of that organization");
  await setSessionCookie(s.userId, org_id);
  return { ok: true };
});
