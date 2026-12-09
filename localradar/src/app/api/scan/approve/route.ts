import { z } from "zod";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { issueApproval } from "@/lib/server/usage";

/** Issued only after the user presses "Approve" on COMMANDER's approval card. */
const Body = z.object({ maxOverUsd: z.number().min(0).max(100) });

export async function POST(req: Request) {
  try {
    await requireCaller(req);
    const { maxOverUsd } = Body.parse(await req.json());
    return json({ token: issueApproval(maxOverUsd) });
  } catch (e) {
    return errorResponse(e);
  }
}
