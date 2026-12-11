import { actorOf, param, route } from "@/lib/http";
import { editClipProject } from "@/lib/pipeline";

export const PATCH = route("operator", async (req, s, ctx) => ({ project: await editClipProject(s.orgId, actorOf(s), await param(ctx), await req.json()) }));
