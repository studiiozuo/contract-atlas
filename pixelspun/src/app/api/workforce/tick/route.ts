import { scheduleDue } from "@/lib/controls";
import { route } from "@/lib/http";
import { tick } from "@/lib/orchestrator/queue";

// "Run one cycle now" — the worker process normally drives this; useful when no worker is running.
export const POST = route("operator", async (_req, s) => {
  const scheduled = await scheduleDue(s.orgId);
  const r = await tick(s.orgId, { maxTasks: 4 });
  return { scheduled, ...r };
});
