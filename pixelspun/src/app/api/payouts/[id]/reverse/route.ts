import { z } from "zod";
import { actorOf, body, param, route } from "@/lib/http";
import { reversePayout } from "@/lib/pipeline";

export const POST = route("admin", async (req, s, ctx) => {
  const { reason } = await body(req, z.object({ reason: z.string().trim().min(3).max(500) }));
  return { reversal: await reversePayout(s.orgId, actorOf(s), await param(ctx), reason) };
});
