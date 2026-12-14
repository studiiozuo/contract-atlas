import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Trend } from "@/lib/types";
import { enqueue } from "@/lib/agents/queue";
import { planCollection } from "@/lib/services/operations";
import { createDesigns } from "@/lib/services/designs";
import { CATEGORIES, upcomingEvents } from "@/lib/engine/trends";
import { dayKey } from "@/lib/format";

export const GET = route(async () => {
  await requireRole("viewer");
  const trends = (await db.list<Trend>("trends")).sort((a, b) => b.total - a.total);
  return { trends, categories: CATEGORIES, upcoming: upcomingEvents(new Date(), 120).slice(0, 8).map((e) => ({ title: e.ev.title, peak: dayKey(e.peak), score: e.score, category: e.ev.category })) };
});

export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ action: "scan" | "shortlist" | "dismiss" | "restore" | "collection" | "generate"; id?: string; count?: number }>(req);
  if (b.action === "scan") return { task: await enqueue("trend.scan", { manual: true }, { label: "Manual trend scan", idempotencyKey: `trend:manual:${new Date().toISOString().slice(0, 15)}` }) };
  const t = b.id ? await db.get<Trend>("trends", b.id) : null;
  if (!t) throw new HttpError(404, "Trend not found");
  if (b.action === "shortlist" || b.action === "dismiss" || b.action === "restore") {
    await db.upsert("trends", { ...t, status: b.action === "shortlist" ? "shortlisted" : b.action === "dismiss" ? "dismissed" : "new" });
    return { ok: true };
  }
  if (b.action === "collection") return { collection: await planCollection({ category: t.category, trendId: t.id }) };
  const r = await createDesigns({ count: Math.min(b.count ?? 6, 50), trendId: t.id, collectionId: t.collectionId, actor: actorOf(u) });
  return { batchId: r.batch.id, created: r.designs.length };
});
