import { z } from "zod";
import { body, handle, ok } from "@/lib/api";
import { searchSam } from "@/lib/sources/sam";
import { spendingOverTime } from "@/lib/sources/usaspending";
import { structured } from "@/lib/ai/claude";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const { service } = await body(req, z.object({ service: z.enum(["anthropic", "sam", "usaspending", "database", "voyage"]) }));
    const t0 = Date.now();
    try {
      let detail = "";
      if (service === "anthropic") {
        const { usage } = await structured({ system: "Connection test.", prompt: "Reply with ok=true.", schema: z.object({ ok: z.boolean() }), effort: "low", maxTokens: 2000 });
        detail = `model ${usage.model}, cost $${usage.costUsd.toFixed(4)}`;
      } else if (service === "sam") {
        const r = await searchSam({ postedFrom: new Date(Date.now() - 86_400_000), postedTo: new Date(), limit: 1 });
        detail = `${r.total} notices in the last day`;
      } else if (service === "usaspending") {
        const r = await spendingOverTime({ startDate: "2024-10-01", endDate: "2025-09-30", naics: ["541511"] });
        detail = `${r.length} fiscal year(s) returned`;
      } else if (service === "database") {
        await db.list("settings");
        detail = `driver: ${db.driver}`;
      } else if (service === "voyage") {
        if (!process.env.VOYAGE_API_KEY) throw new Error("VOYAGE_API_KEY not set");
        const r = await fetch("https://api.voyageai.com/v1/embeddings", { method: "POST", headers: { Authorization: `Bearer ${process.env.VOYAGE_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ input: ["test"], model: "voyage-3.5" }) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        detail = "embeddings OK";
      }
      return ok({ ok: true, ms: Date.now() - t0, detail });
    } catch (e) {
      return ok({ ok: false, ms: Date.now() - t0, detail: e instanceof Error ? e.message : String(e) });
    }
  });
}
