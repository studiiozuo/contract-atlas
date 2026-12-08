import { db } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { aiConfigured } from "@/lib/ai/claude";
import { runAgent } from "@/lib/agents/runner";
import { buildDailyReport } from "@/lib/agents/handlers/analysis";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST() {
  return handle(async () => {
    if (aiConfigured()) {
      const run = await runAgent("atlas-commander", "daily-report");
      if (run.status === "succeeded") return ok({ run });
    }
    // Deterministic report without the AI summary (AI not configured, budget reached or AI call failed).
    const report = await buildDailyReport(false);
    await db.upsert("reports", report);
    return ok({ report });
  });
}
