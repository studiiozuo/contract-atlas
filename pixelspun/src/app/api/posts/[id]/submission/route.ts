import { actorOf, param, route } from "@/lib/http";
import { recordSubmission } from "@/lib/pipeline";

export const POST = route("operator", async (req, s, ctx) => ({ submission: await recordSubmission(s.orgId, actorOf(s), await param(ctx), await req.json()) }));
