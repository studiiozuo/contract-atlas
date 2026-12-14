import { route, body, actorOf } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { runDesignAction, type DesignAction } from "@/lib/design-actions";

export const POST = route<{ id: string }>(async (req, { id }) => {
  const u = await requireRole("editor");
  const a = await body<DesignAction>(req);
  return (await runDesignAction(id, a, u, actorOf(u))) ?? { ok: true };
});
