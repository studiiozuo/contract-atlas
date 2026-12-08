import { z } from "zod";
import { body, handle, ok } from "@/lib/api";
import { enqueue, runAgent } from "@/lib/agents/runner";
import { agentById } from "@/lib/agents/registry";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Run = z.object({ agentId: z.string(), task: z.string(), input: z.record(z.string(), z.unknown()).default({}), queue: z.boolean().default(false) });

export async function POST(req: Request) {
  return handle(async () => {
    const b = await body(req, Run);
    const def = agentById(b.agentId);
    if (!def || !def.tasks.some((t) => t.id === b.task)) throw new Error("Unknown agent or task");
    if (b.queue) return ok({ job: await enqueue(b.agentId, b.task, b.input) }, 202);
    return ok({ run: await runAgent(b.agentId, b.task, b.input) });
  });
}
