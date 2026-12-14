import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { runDesignAction, type DesignAction } from "@/lib/design-actions";
import { db } from "@/lib/db";
import type { Design } from "@/lib/types";

/** Batch operations report per-item outcomes so failed items can be retried individually. */
export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ ids: string[]; op: DesignAction }>(req);
  if (!Array.isArray(b.ids) || !b.ids.length) throw new HttpError(400, "Select at least one design");
  if (b.ids.length > 200) throw new HttpError(400, "At most 200 designs per batch");
  const results: { id: string; ok: boolean; error?: string }[] = [];
  for (const id of b.ids) {
    try {
      let op = b.op;
      if (op.action === "approve") {
        const d = await db.get<Design>("designs", id);
        op = { ...op, versionId: d?.currentVersionId ?? "" };
      }
      await runDesignAction(id, op, u, actorOf(u));
      results.push({ id, ok: true });
    } catch (e) {
      results.push({ id, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { results, ok: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length };
});
