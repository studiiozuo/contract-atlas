import { z } from "zod";
import { db, newId } from "@/lib/db";
import { body, fail, handle, ok } from "@/lib/api";
import type { Opportunity, Supplier } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };
const Patch = z.object({
  verification: z.enum(["unverified", "contacted", "verified"]).optional(),
  addQuote: z.object({ opportunityId: z.string().optional(), item: z.string(), unitPrice: z.number().positive(), quantity: z.number().positive(), leadTimeDays: z.number().min(0), validUntil: z.string().optional(), verified: z.boolean(), documentRef: z.string().optional() }).optional(),
  applyQuoteToOpportunity: z.string().optional(),
  addCommunication: z.object({ channel: z.string(), summary: z.string() }).optional(),
  fields: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const s = await db.get<Supplier>("suppliers", (await params).id);
    if (!s) return fail("Not found", 404);
    const b = await body(req, Patch);
    if (b.verification) s.verification = b.verification;
    if (b.fields) Object.assign(s, b.fields, { id: s.id, quotes: s.quotes });
    if (b.addCommunication) s.communications.push({ at: new Date().toISOString(), ...b.addCommunication });
    if (b.addQuote) {
      const q = { id: newId("q_"), receivedAt: new Date().toISOString(), ...b.addQuote };
      s.quotes.push(q);
      // Feed a quote into the opportunity's financial model.
      const oppId = b.applyQuoteToOpportunity ?? b.addQuote.opportunityId;
      if (oppId) {
        const o = await db.get<Opportunity>("opportunities", oppId);
        if (o) {
          o.financial = { ...o.financial, unitCost: q.unitPrice, supplierQuoteId: q.id, supplierQuoteVerified: q.verified, supplierLeadTimeDays: q.leadTimeDays, units: o.financial.units ?? q.quantity };
          o.signals = { ...o.signals, hasVerifiedSupplier: q.verified && s.verification === "verified" };
          o.audit.push({ at: new Date().toISOString(), actor: "founder", action: "supplier quote applied", detail: `${s.name}: $${q.unitPrice}/unit ${q.verified ? "(written quote)" : "(unverified)"}` });
          await db.upsert("opportunities", o);
        }
      }
    }
    return ok(await db.upsert("suppliers", s));
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  await db.remove("suppliers", (await params).id);
  return ok({ ok: true });
}
