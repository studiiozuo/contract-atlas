import { actorOf, param, route } from "@/lib/http";
import { updateSubmission } from "@/lib/pipeline";

export const PATCH = route("operator", async (req, s, ctx) => ({ submission: await updateSubmission(s.orgId, actorOf(s), await param(ctx), await req.json()) }));
