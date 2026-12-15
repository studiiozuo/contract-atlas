import { handle, ok } from "@/lib/api";
import { cancelTask, drainQueue } from "@/lib/agents/runner";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Process due tasks now (the same work the scheduler does). */
export async function POST() {
  return handle(async () => ok(await drainQueue(5, 270_000)));
}

export async function DELETE(req: Request) {
  return handle(async () => {
    const id = new URL(req.url).searchParams.get("id");
    if (id) await cancelTask(id);
    return ok({ cancelled: id });
  });
}
