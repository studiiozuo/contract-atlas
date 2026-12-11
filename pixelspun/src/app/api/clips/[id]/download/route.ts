import { audit } from "@/lib/audit";
import { db } from "@/lib/db/store";
import { actorOf, HttpError, param, route } from "@/lib/http";
import { mediaResponse } from "@/lib/media";

export const GET = route("viewer", async (req, s, ctx) => {
  const p = await db().get("clip_projects", s.orgId, await param(ctx));
  const clip = p?.current_render_id ? await db().get("rendered_clips", s.orgId, p.current_render_id) : null;
  if (!p || !clip) throw new HttpError(404, "not_rendered", "No rendered clip yet");
  await audit(s.orgId, actorOf(s), "clip.download", { table: "rendered_clips", id: clip.id });
  const name = p.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 60).replace(/\s+/g, "-") || "clip";
  return mediaResponse(req, s.orgId, clip.storage_key, `${name}.mp4`);
});
