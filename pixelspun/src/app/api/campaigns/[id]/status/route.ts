import { z } from "zod";
import { actorOf, body, param, route } from "@/lib/http";
import { setCampaignStatus } from "@/lib/pipeline";

export const POST = route("operator", async (req, s, ctx) => {
  const { status } = await body(req, z.object({ status: z.enum(["PAUSED", "REJECTED", "ACTIVE"]) }));
  return { campaign: await setCampaignStatus(s.orgId, actorOf(s), await param(ctx), status) };
});
