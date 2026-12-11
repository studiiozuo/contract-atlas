import { z } from "zod";
import { db } from "@/lib/db/store";
import { body, route } from "@/lib/http";

export const GET = route("viewer", async (_req, s) => {
  const all = await db().list("notifications", s.orgId, {}, { orderBy: "created_at", desc: true, limit: 50 });
  const mine = all.filter((n) => !n.user_id || n.user_id === s.userId);
  return { notifications: mine, unread: mine.filter((n) => !n.read_at).length };
});
export const POST = route("viewer", async (req, s) => {
  const { ids } = await body(req, z.object({ ids: z.array(z.string().uuid()).max(100).optional() }));
  const store = db();
  const targets = ids ?? (await store.list("notifications", s.orgId, { read_at: null }, { limit: 200 })).map((n) => n.id);
  const now = new Date().toISOString();
  for (const id of targets) {
    const n = await store.get("notifications", s.orgId, id);
    if (n && !n.read_at && (!n.user_id || n.user_id === s.userId)) await store.update("notifications", s.orgId, id, { read_at: now });
  }
  return { ok: true };
});
