import { audit } from "@/lib/audit";
import { db } from "@/lib/db/store";
import { actorOf, param, route } from "@/lib/http";

export const DELETE = route("admin", async (_req, s, ctx) => {
  const id = await param(ctx);
  await db().update("social_accounts", s.orgId, id, { status: "disabled" });
  await audit(s.orgId, actorOf(s), "social_account.disable", { table: "social_accounts", id });
  return { ok: true };
});
