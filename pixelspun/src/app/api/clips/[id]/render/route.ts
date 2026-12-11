import { actorOf, param, route } from "@/lib/http";
import { requestRender } from "@/lib/pipeline";

export const POST = route("operator", async (_req, s, ctx) => ({ task: await requestRender(s.orgId, actorOf(s), await param(ctx)) }));
