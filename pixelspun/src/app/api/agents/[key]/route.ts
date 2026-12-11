import { z } from "zod";
import { setAgentPaused } from "@/lib/controls";
import { body, HttpError, param, route } from "@/lib/http";

export const POST = route("operator", async (req, s, ctx) => {
  const { paused } = await body(req, z.object({ paused: z.boolean() }));
  const a = await setAgentPaused(s.orgId, s.userId, await param(ctx, "key"), paused);
  if (!a) throw new HttpError(404, "not_found");
  return { agent: a };
});
