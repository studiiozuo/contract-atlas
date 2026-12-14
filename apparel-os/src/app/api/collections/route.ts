import { route, body } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Collection, Design } from "@/lib/types";
import { planCollection } from "@/lib/services/operations";

export const GET = route(async () => {
  await requireRole("viewer");
  const designs = await db.list<Design>("designs");
  const cols = (await db.list<Collection>("collections")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { collections: cols.map((c) => ({ ...c, designCount: designs.filter((d) => d.collectionId === c.id).length, approved: designs.filter((d) => d.collectionId === c.id && d.approvedVersionId).length, published: designs.filter((d) => d.collectionId === c.id && d.status === "published").length })) };
});
export const POST = route(async (req) => {
  await requireRole("editor");
  const b = await body<{ category: string; name?: string; trendId?: string }>(req);
  if (!b.category) throw new HttpError(400, "Choose a category");
  return { collection: await planCollection({ category: b.category, name: b.name?.trim() || undefined, trendId: b.trendId, custom: true }) };
});
