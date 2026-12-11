import { actorOf, param, route } from "@/lib/http";
import { recordMetrics } from "@/lib/pipeline";

// Manual metric entry (numbers copied from the platform/campaign dashboard). Never synthesized.
export const POST = route("operator", async (req, s, ctx) => ({ metric: await recordMetrics(s.orgId, actorOf(s), await param(ctx), await req.json()) }));
