import { z } from "zod";
import { db, newId } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";
import type { SavedSearch } from "@/lib/types";

export const dynamic = "force-dynamic";
export async function GET() {
  return ok(await db.list<SavedSearch>("saved_searches"));
}
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body(req, z.object({ name: z.string().min(1), query: z.record(z.string(), z.unknown()) }));
    return ok(await db.upsert<SavedSearch>("saved_searches", { id: newId("ss_"), ...b, createdAt: new Date().toISOString() }), 201);
  });
}
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (id) await db.remove("saved_searches", id);
  return ok({ ok: true });
}
