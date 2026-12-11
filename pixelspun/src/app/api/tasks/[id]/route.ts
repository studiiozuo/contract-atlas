import { z } from "zod";
import { actorOf, body, param, route } from "@/lib/http";
import { cancelTask, retryTask } from "@/lib/orchestrator/queue";

export const POST = route("operator", async (req, s, ctx) => {
  const { action } = await body(req, z.object({ action: z.enum(["retry", "cancel"]) }));
  const id = await param(ctx);
  return { task: action === "retry" ? await retryTask(s.orgId, id, actorOf(s)) : await cancelTask(s.orgId, id, s.userId) };
});
