import { route } from "@/lib/http";
import { buildDailyReport } from "@/lib/orchestrator/handlers";
import { enqueue } from "@/lib/orchestrator/queue";

export const GET = route("viewer", async (req, s) => {
  const d = new URL(req.url).searchParams.get("date");
  return { report: await buildDailyReport(s.orgId, d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T12:00:00Z") : new Date()) };
});
// File the report now via Ada (notification + memory + compliance sweep).
export const POST = route("operator", async (_req, s) => ({ task: await enqueue(s.orgId, { task_type: "ceo.daily_report", input: { date: new Date().toISOString().slice(0, 10) }, idempotency_key: `report:manual:${Date.now()}`, priority: 30 }) }));
