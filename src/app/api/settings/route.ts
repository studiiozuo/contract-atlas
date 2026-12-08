import { z } from "zod";
import { body, handle, ok } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/services";

export async function GET() {
  return ok(await getSettings());
}
export async function PATCH(req: Request) {
  return handle(async () => {
    const b = await body(req, z.object({ aiMonthlyBudgetUsd: z.number().min(0).max(100000) }));
    return ok(await saveSettings(b));
  });
}
