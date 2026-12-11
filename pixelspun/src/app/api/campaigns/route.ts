import { db } from "@/lib/db/store";
import { actorOf, route } from "@/lib/http";
import { importCampaign } from "@/lib/pipeline";

export const GET = route("viewer", async (_req, s) => ({ campaigns: await db().list("campaigns", s.orgId, {}, { orderBy: "created_at", desc: true }) }));
export const POST = route("operator", async (req, s) => ({ campaign: await importCampaign(s.orgId, actorOf(s), await req.json()) }));
