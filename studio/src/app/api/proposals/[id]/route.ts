import { z } from "zod";
import { body, fail, handle, ok } from "@/lib/api";
import { db, newId, nowIso } from "@/lib/db";
import { economics } from "@/lib/engine/pricing";
import { activity, setStage } from "@/lib/services";
import type { Communication, Proposal } from "@/lib/types";

export const dynamic = "force-dynamic";

const Patch = z.object({
  op: z.enum(["save", "approve", "mark_sent", "accepted", "rejected", "reopen"]),
  title: z.string().max(200).optional(),
  body: z.string().max(60000).optional(),
  lineItems: z.array(z.object({ label: z.string().max(200), amountUsd: z.coerce.number().min(-1_000_000).max(10_000_000) })).max(30).optional(),
  estCostUsd: z.coerce.number().min(0).max(10_000_000).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await params).id;
    const p = await db.get<Proposal>("proposals", id);
    if (!p) return fail("Not found", 404);
    const o = await body(req, Patch);
    let next: Proposal = { ...p };
    if (o.title !== undefined) next.title = o.title;
    if (o.body !== undefined) next.body = o.body;
    if (o.lineItems) next.lineItems = o.lineItems;
    if (o.estCostUsd !== undefined) next.estCostUsd = o.estCostUsd;
    const price = next.lineItems.reduce((s, l) => s + l.amountUsd, 0);
    next = { ...next, ...economics(price, next.estCostUsd) };
    if (o.op !== "save" && o.op !== "reopen" && p.demo) return fail("Demonstration proposals cannot be approved or sent");
    if (o.op === "approve") {
      if (/\[NEEDS INPUT|\[Your name\]/i.test(next.body)) return fail("Fill in the bracketed placeholders before approving");
      next = { ...next, status: "approved", approvedAt: nowIso() };
      await activity("proposal", `Proposal approved by operator: ${next.title}`, { companyId: p.companyId });
    }
    if (o.op === "mark_sent") {
      if (next.status !== "approved") return fail("Approve the proposal before marking it sent");
      next = { ...next, status: "sent", sentAt: nowIso() };
      await db.upsert<Communication>("communication_history", { id: newId("cm_"), companyId: p.companyId, direction: "outbound", channel: "email", summary: `Proposal sent: ${next.title} ($${next.priceUsd.toLocaleString()})`, outcome: "sent", at: nowIso() });
      await setStage(p.companyId, "proposal_sent", { onlyForward: true });
    }
    if (o.op === "accepted") {
      next.status = "accepted";
      await setStage(p.companyId, "negotiating", { onlyForward: true });
    }
    if (o.op === "rejected") next.status = "rejected";
    if (o.op === "reopen") next.status = "draft";
    await db.upsert("proposals", next);
    return ok(next);
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await db.remove("proposals", (await params).id);
    return ok({ deleted: true });
  });
}
