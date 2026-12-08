import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import type { Finding } from "@/lib/types";

export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const f = await db.get<Finding>("findings", (await params).id);
  if (!f) return fail("Not found", 404);
  return ok(await db.upsert("findings", { ...f, reviewed: true }));
}
