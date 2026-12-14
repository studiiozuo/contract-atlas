import { route, body } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Collection, Design, Trend } from "@/lib/types";
import { designCards } from "@/lib/views";

export const GET = route<{ id: string }>(async (_r, { id }) => {
  await requireRole("viewer");
  const c = await db.get<Collection>("collections", id);
  if (!c) throw new HttpError(404, "Collection not found");
  const designs = (await db.list<Design>("designs")).filter((d) => d.collectionId === id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { collection: c, trend: c.trendId ? await db.get<Trend>("trends", c.trendId) : null, designs: await designCards(designs) };
});
export const PATCH = route<{ id: string }>(async (req, { id }) => {
  await requireRole("editor");
  const c = await db.get<Collection>("collections", id);
  if (!c) throw new HttpError(404, "Collection not found");
  const b = await body<Partial<Pick<Collection, "name" | "description" | "branding" | "concepts" | "palette">>>(req);
  await db.upsert("collections", { ...c, ...b, id });
  return { ok: true };
});
