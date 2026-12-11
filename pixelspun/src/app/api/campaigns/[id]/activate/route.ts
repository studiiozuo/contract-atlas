import { actorOf, param, route } from "@/lib/http";
import { activateCampaign } from "@/lib/pipeline";

export const POST = route("operator", async (_req, s, ctx) => ({ campaign: await activateCampaign(s.orgId, actorOf(s), await param(ctx)) }));
