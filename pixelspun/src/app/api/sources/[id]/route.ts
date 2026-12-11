import { db } from "@/lib/db/store";
import { HttpError, param, route } from "@/lib/http";

export const GET = route("viewer", async (_req, s, ctx) => {
  const id = await param(ctx);
  const store = db();
  const asset = await store.get("source_assets", s.orgId, id);
  if (!asset) throw new HttpError(404, "not_found");
  const [candidates, transcriptions, tasks] = await Promise.all([
    store.list("clip_candidates", s.orgId, { source_asset_id: id }, { orderBy: "score", desc: true }),
    store.list("transcriptions", s.orgId, { source_asset_id: id }, { orderBy: "created_at", desc: true }),
    store.list("agent_tasks", s.orgId, { idempotency_key: [`probe:${id}`, `transcribe:${id}`, `analyze:${id}`] }),
  ]);
  return { asset, candidates, transcriptions, tasks };
});
