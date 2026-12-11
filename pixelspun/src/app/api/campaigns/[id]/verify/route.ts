import { actorOf, param, route } from "@/lib/http";
import { verifyCampaignTerms } from "@/lib/pipeline";

// Human confirms the official terms were re-checked at the source (records last_verified_at).
export const POST = route("operator", async (_req, s, ctx) => ({ campaign: await verifyCampaignTerms(s.orgId, actorOf(s), await param(ctx)) }));
