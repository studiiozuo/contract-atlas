import { after } from "next/server";
import { z } from "zod";
import { body, fail, handle, ok } from "@/lib/api";
import { drainQueue, startWorkflow } from "@/lib/agents/runner";
import { activity, getSettings, saveSettings, spend } from "@/lib/services";
import { nowIso } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Op = z.object({ op: z.enum(["run", "approve", "revoke"]) });

export async function POST(req: Request) {
  return handle(async () => {
    const { op } = await body(req, Op);
    const settings = await getSettings();
    if (op === "approve") {
      await saveSettings({ workflowApproved: true, workflowApprovedAt: nowIso() });
      await activity("security", `Operator approved the recurring daily workflow (${settings.workflowSchedule} UTC)`);
      return ok({ approved: true });
    }
    if (op === "revoke") {
      await saveSettings({ workflowApproved: false });
      await activity("security", "Recurring daily workflow disabled by operator");
      return ok({ approved: false });
    }
    const month = await spend();
    if (month >= settings.monthlyBudgetUsd) return fail(`Monthly budget reached ($${month.toFixed(2)} of $${settings.monthlyBudgetUsd})`, 402);
    const id = await startWorkflow("manual");
    after(async () => {
      await drainQueue(13, 280_000);
    });
    return ok({ workflowId: id });
  });
}
