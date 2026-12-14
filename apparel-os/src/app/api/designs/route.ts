import { route, body, actorOf } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { ArtStyle, Design, Placement } from "@/lib/types";
import { createDesigns } from "@/lib/services/designs";
import { designCards } from "@/lib/views";

export const GET = route(async (req) => {
  await requireRole("viewer");
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status")?.split(",").filter(Boolean);
  const q = sp.get("q")?.toLowerCase();
  const collection = sp.get("collection");
  const sort = sp.get("sort") ?? "updated";
  const limit = Math.min(Number(sp.get("limit") ?? 120), 500);
  let list = await db.list<Design>("designs");
  if (status?.length) list = list.filter((d) => status.includes(d.status));
  if (collection) list = list.filter((d) => d.collectionId === collection);
  if (q) list = list.filter((d) => `${d.name} ${d.tags.join(" ")} ${d.id}`.toLowerCase().includes(q));
  list.sort((a, b) => (sort === "quality" ? (b.qualityScore ?? 0) - (a.qualityScore ?? 0) : sort === "trend" ? (b.trendScore ?? 0) - (a.trendScore ?? 0) : b.updatedAt.localeCompare(a.updatedAt)));
  const counts: Record<string, number> = {};
  for (const d of await db.list<Design>("designs")) counts[d.status] = (counts[d.status] ?? 0) + 1;
  return { designs: await designCards(list.slice(0, limit)), total: list.length, counts };
});

export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ count?: number; category?: string; collectionId?: string; trendId?: string; style?: ArtStyle; garmentId?: string; placement?: Placement; prompt?: string; headline?: string }>(req);
  const r = await createDesigns({ ...b, count: Number(b.count ?? 1), actor: actorOf(u) });
  return { batchId: r.batch.id, created: r.designs.map((d) => d.id), skipped: r.skipped };
});
