import { z } from "zod";
import { body, handle, ok } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/services";
import { isValidCron } from "@/lib/cron";

export const dynamic = "force-dynamic";

const Pkg = z.object({
  id: z.string().max(40), name: z.string().min(1).max(60), priceUsd: z.coerce.number().min(0).max(10_000_000), priceIsFloor: z.boolean().optional(),
  items: z.array(z.string().max(200)).max(20), episodes: z.coerce.number().int().min(1).max(500), episodeSeconds: z.coerce.number().int().min(5).max(3600),
  estCostUsd: z.coerce.number().min(0).max(10_000_000), revisions: z.coerce.number().int().min(0).max(20),
});
const Patch = z.object({
  studioName: z.string().max(120), senderName: z.string().max(120), senderEmail: z.union([z.string().email(), z.literal("")]), replyTo: z.union([z.string().email(), z.literal("")]),
  postalAddress: z.string().max(300), website: z.string().max(300),
  monthlyBudgetUsd: z.coerce.number().min(0).max(100_000), dailyPaidCallLimit: z.coerce.number().int().min(0).max(100_000), suspendOptionalWhenOverBudget: z.boolean(),
  searchCacheHours: z.coerce.number().min(0).max(24 * 90), researchRefreshDays: z.coerce.number().min(1).max(365),
  packages: z.array(Pkg).min(1).max(12),
  dailyTargets: z.object({ discovered: z.coerce.number().int().min(0).max(1000), qualified: z.coerce.number().int().min(0).max(1000), highPriority: z.coerce.number().int().min(0).max(1000), concepts: z.coerce.number().int().min(0).max(1000), proposals: z.coerce.number().int().min(0).max(1000) }),
  workflowSchedule: z.string().refine(isValidCron, "must be a 5-field cron expression"),
  followUpDays: z.array(z.coerce.number().int().min(1).max(120)).max(6),
  discovery: z.object({ countries: z.array(z.string().max(80)).max(20), industries: z.array(z.string().max(80)).max(30), sizes: z.array(z.string().max(40)).max(10), keywords: z.array(z.string().max(80)).max(20) }),
}).partial();

export async function GET() {
  return handle(async () => ok(await getSettings()));
}
export async function PATCH(req: Request) {
  return handle(async () => ok(await saveSettings(await body(req, Patch))));
}
