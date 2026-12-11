import { z } from "zod";
import { actorOf, body, param, route } from "@/lib/http";
import { attachTranscript } from "@/lib/pipeline";

export const POST = route("operator", async (req, s, ctx) => {
  const i = await body(req, z.object({ content: z.string().min(1).max(5_000_000), filename: z.string().min(1).max(200) }));
  return attachTranscript(s.orgId, actorOf(s), await param(ctx), i.content, i.filename);
});
