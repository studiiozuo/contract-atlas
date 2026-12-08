import { z } from "zod";
import { db } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";
import { getActiveProfile } from "@/lib/services";
import { normalizeWeights } from "@/lib/engine/scoring";
import type { ScoringProfile } from "@/lib/types";

export const dynamic = "force-dynamic";
export async function GET() {
  return ok(await db.list<ScoringProfile>("scoring_profiles"));
}

const Save = z.object({ id: z.string().optional(), name: z.string().min(1), weights: z.record(z.string(), z.number().min(0)), targetMargin: z.number().min(0.01).max(1), activate: z.boolean().default(true) });
export async function PUT(req: Request) {
  return handle(async () => {
    const b = await body(req, Save);
    const id = b.id && b.id !== "default" ? b.id : `sp_${b.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const sp: ScoringProfile = { id, name: b.name, weights: normalizeWeights(b.weights), targetMargin: b.targetMargin, updatedAt: new Date().toISOString() };
    await db.upsert("scoring_profiles", sp);
    if (b.activate) {
      const p = await getActiveProfile();
      await db.upsert("company_profiles", { ...p, scoringProfileId: id });
    }
    return ok(sp);
  });
}
