import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db, now } from "@/lib/db";
import type { Design } from "@/lib/types";
import { designDetail } from "@/lib/views";
import { updatePrompt } from "@/lib/services/designs";
import { audit } from "@/lib/services/events";

export const GET = route<{ id: string }>(async (_req, { id }) => {
  await requireRole("viewer");
  const d = await designDetail(id);
  if (!d) throw new HttpError(404, "Design not found");
  return d;
});

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const u = await requireRole("editor");
  const b = await body<{ name?: string; prompt?: string; collectionId?: string | null; tags?: string[] }>(req);
  const d = await db.get<Design>("designs", id);
  if (!d) throw new HttpError(404, "Design not found");
  if (b.prompt !== undefined) await updatePrompt(id, b.prompt, actorOf(u));
  const fresh = (await db.get<Design>("designs", id))!;
  await db.upsert("designs", { ...fresh, name: b.name?.trim() || fresh.name, collectionId: b.collectionId === null ? undefined : (b.collectionId ?? fresh.collectionId), tags: b.tags ?? fresh.tags, updatedAt: now() });
  await audit(actorOf(u), "design.updated", { kind: "design", id }, Object.keys(b).join(", "));
  return { ok: true };
});
