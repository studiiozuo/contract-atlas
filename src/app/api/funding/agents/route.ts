import { z } from "zod";
import { body, fail, ok } from "@/lib/api";
import { runAgent } from "@/lib/agents/runner";
import { agentById } from "@/lib/agents/registry";
import { kick } from "@/lib/funding/heartbeat";
import { guarded } from "@/lib/funding/http";
import { enqueueOnce } from "@/lib/funding/queue";
import { FUNDING_AGENT_IDS } from "@/lib/funding/state";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Run = z.object({ agentId: z.string(), input: z.record(z.string(), z.unknown()).default({}) });
const INSTANT = ["funding-qualifier", "funding-commander"];

export async function POST(req: Request) {
  return guarded(async () => {
    const b = await body(req, Run);
    if (!FUNDING_AGENT_IDS.includes(b.agentId)) return fail("Unknown funding agent", 400);
    const def = agentById(b.agentId)!;
    if (INSTANT.includes(b.agentId)) return ok({ run: await runAgent(b.agentId, def.tasks[0].id, b.input) });
    const job = await enqueueOnce(b.agentId, def.tasks[0].id, b.input);
    kick(2);
    return ok({ queued: Boolean(job) }, 202);
  });
}
