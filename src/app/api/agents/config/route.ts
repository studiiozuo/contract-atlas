import { z } from "zod";
import { db } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";
import { getAgentConfigs } from "@/lib/services";
import { isValidCron } from "@/lib/cron";

const Patch = z.object({
  id: z.string(),
  paused: z.boolean().optional(),
  enabled: z.boolean().optional(),
  monthlyBudgetUsd: z.number().min(0).max(10000).optional(),
  schedule: z.string().optional(),
  priorities: z.array(z.string()).optional(),
});

export async function PATCH(req: Request) {
  return handle(async () => {
    const b = await body(req, Patch);
    const configs = await getAgentConfigs();
    const cur = configs[b.id];
    if (!cur) throw new Error("Unknown agent");
    if (b.schedule && !isValidCron(b.schedule)) throw new Error("Invalid cron expression (5 fields, UTC)");
    const next = { ...cur, ...b, schedule: b.schedule === "" ? undefined : b.schedule ?? cur.schedule, updatedAt: new Date().toISOString() };
    await db.upsert("agent_configs", next);
    return ok(next);
  });
}
