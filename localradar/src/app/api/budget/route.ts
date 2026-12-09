import { z } from "zod";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { setBudget, snapshot } from "@/lib/server/usage";

export const dynamic = "force-dynamic";

const Body = z.object({
  dailyBudget: z.number().min(0).max(1000).optional(),
  monthlyBudget: z.number().min(0).max(10000).optional(),
  maxRequestsPerScan: z.number().int().min(1).max(40).optional(),
  throttleMs: z.number().int().min(0).max(5000).optional(),
});

export async function GET() {
  return json(await snapshot());
}

export async function POST(req: Request) {
  try {
    await requireCaller(req);
    const patch = Body.parse(await req.json());
    await setBudget(patch);
    return json(await snapshot());
  } catch (e) {
    return errorResponse(e);
  }
}
