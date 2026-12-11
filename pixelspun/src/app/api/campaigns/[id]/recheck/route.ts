import { db } from "@/lib/db/store";
import { HttpError, param, route } from "@/lib/http";
import { queueCampaignChecks } from "@/lib/pipeline";

export const POST = route("operator", async (_req, s, ctx) => {
  const c = await db().get("campaigns", s.orgId, await param(ctx));
  if (!c) throw new HttpError(404, "not_found");
  await queueCampaignChecks(s.orgId, c);
  return { ok: true };
});
