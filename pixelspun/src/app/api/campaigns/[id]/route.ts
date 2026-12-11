import { db } from "@/lib/db/store";
import { actorOf, HttpError, param, route } from "@/lib/http";
import { updateCampaign } from "@/lib/pipeline";

export const GET = route("viewer", async (_req, s, ctx) => {
  const id = await param(ctx);
  const store = db();
  const campaign = await store.get("campaigns", s.orgId, id);
  if (!campaign) throw new HttpError(404, "not_found");
  const [rules, sources] = await Promise.all([store.list("campaign_rules", s.orgId, { campaign_id: id }), store.list("source_assets", s.orgId, { campaign_id: id })]);
  return { campaign, rules, sources };
});
export const PATCH = route("operator", async (req, s, ctx) => ({ campaign: await updateCampaign(s.orgId, actorOf(s), await param(ctx), await req.json()) }));
