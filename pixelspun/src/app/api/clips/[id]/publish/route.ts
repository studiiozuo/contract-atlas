import { actorOf, param, route } from "@/lib/http";
import { registerPublished } from "@/lib/pipeline";

// Registers a post the human published manually. Refused unless the current render carries a valid signed approval.
export const POST = route("operator", async (req, s, ctx) => ({ post: await registerPublished(s.orgId, actorOf(s), await param(ctx), await req.json()) }));
