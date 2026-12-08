import { z } from "zod";
import { db, newId } from "@/lib/db";
import { body, fail, handle, ok } from "@/lib/api";
import type { ActiveContract } from "@/lib/types";

const Patch = z.object({
  addMilestone: z.object({ title: z.string(), due: z.string() }).optional(),
  toggleMilestone: z.string().optional(),
  addInvoice: z.object({ number: z.string(), amount: z.number().positive(), issuedAt: z.string(), dueAt: z.string() }).optional(),
  payInvoice: z.object({ id: z.string(), paidAmount: z.number().min(0), paidAt: z.string().optional() }).optional(),
  costsIncurred: z.number().min(0).optional(),
  notes: z.string().optional(),
});
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const c = await db.get<ActiveContract>("contracts", (await params).id);
    if (!c) return fail("Not found", 404);
    const b = await body(req, Patch);
    if (b.addMilestone) c.milestones.push({ id: newId("m_"), ...b.addMilestone, done: false });
    if (b.toggleMilestone) c.milestones = c.milestones.map((m) => (m.id === b.toggleMilestone ? { ...m, done: !m.done } : m));
    if (b.addInvoice) c.invoices.push({ id: newId("i_"), ...b.addInvoice });
    if (b.payInvoice) c.invoices = c.invoices.map((i) => (i.id === b.payInvoice!.id ? { ...i, paidAmount: b.payInvoice!.paidAmount, paidAt: b.payInvoice!.paidAt ?? new Date().toISOString() } : i));
    if (b.costsIncurred !== undefined) c.costsIncurred = b.costsIncurred;
    if (b.notes !== undefined) c.notes = b.notes;
    return ok(await db.upsert("contracts", c));
  });
}
