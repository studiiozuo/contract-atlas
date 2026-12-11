// Scheduled queue drain for serverless deployments (the Railway worker is the primary runner).
// Requires Authorization: Bearer $CRON_SECRET. Drains the live queue when live is enabled.
import { runJobs } from "@/lib/pw/engine";
import { getSettings } from "@/lib/pw/ops";
import { storeFor } from "@/lib/pw/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "unauthorized" }, { status: 401 });
  const live = storeFor("live");
  if (!(await getSettings(live)).liveEnabled) return Response.json({ skipped: "live workforce not enabled" });
  return Response.json(await runJobs(live, Number(process.env.WORKER_BATCH ?? 10), 50_000));
}
