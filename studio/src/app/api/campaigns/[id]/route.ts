import { after } from "next/server";
import { z } from "zod";
import { body, fail, handle, ok } from "@/lib/api";
import { db } from "@/lib/db";
import { drainQueue, enqueue } from "@/lib/agents/runner";
import type { Campaign } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await params).id;
    const c = await db.get<Campaign>("campaigns", id);
    if (!c) return fail("Not found", 404);
    const { op } = await body(req, z.object({ op: z.enum(["run", "cancel"]) }));
    if (op === "cancel") {
      await db.upsert("campaigns", { ...c, status: "cancelled" as const });
      return ok({ cancelled: true });
    }
    await db.upsert("campaigns", { ...c, status: "queued" as const });
    await enqueue("discovery", "discover", { campaignId: id });
    after(async () => {
      await drainQueue(2, 280_000);
    });
    return ok({ queued: true });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await db.remove("campaigns", (await params).id);
    return ok({ deleted: true });
  });
}
