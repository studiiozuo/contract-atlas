import { z } from "zod";
import { body, param, route } from "@/lib/http";
import { decideApproval } from "@/lib/pipeline";

// Human decision → HMAC-signed approval record bound to the exact payload hash.
export const POST = route("operator", async (req, s, ctx) => {
  const i = await body(req, z.object({ decision: z.enum(["approved", "rejected", "revision_requested"]), note: z.string().max(2000).default("") }));
  if (i.decision !== "approved" && !i.note.trim()) return Response.json({ error: "note_required", message: "Add a note explaining the rejection or requested revision" }, { status: 400 });
  return { approval: await decideApproval(s.orgId, s.userId, await param(ctx), i.decision, i.note) };
});
