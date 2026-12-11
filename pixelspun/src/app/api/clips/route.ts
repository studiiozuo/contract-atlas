import { z } from "zod";
import { actorOf, body, route } from "@/lib/http";
import { createClipProject, createClipProjectFromCandidate } from "@/lib/pipeline";

const FromCandidate = z.object({ candidate_id: z.string().uuid(), auto_render: z.boolean().default(false), experiment_tag: z.string().max(60).nullable().optional(), variant: z.string().max(20).nullable().optional() });
const Manual = z.object({ source_asset_id: z.string().uuid(), title: z.string().trim().min(1).max(200), start_s: z.number().min(0), end_s: z.number().positive() });

export const POST = route("operator", async (req, s) => {
  const raw = await body(req, z.union([FromCandidate, Manual]));
  if ("candidate_id" in raw) return { project: await createClipProjectFromCandidate(s.orgId, raw.candidate_id, actorOf(s), { autoRender: raw.auto_render, experiment_tag: raw.experiment_tag, variant: raw.variant }) };
  return { project: await createClipProject(s.orgId, actorOf(s), raw) };
});
