import { db } from "@/lib/db";
import { ok } from "@/lib/api";
import { sampleContracts, sampleOpportunities, sampleSuppliers } from "@/lib/sample";
import type { ActiveContract, Opportunity, Supplier } from "@/lib/types";

export async function POST() {
  await db.upsertMany("opportunities", sampleOpportunities());
  await db.upsertMany("suppliers", sampleSuppliers());
  await db.upsertMany("contracts", sampleContracts());
  return ok({ ok: true });
}
export async function DELETE() {
  for (const o of await db.list<Opportunity>("opportunities")) if (o.isSample) await db.remove("opportunities", o.id);
  for (const s of await db.list<Supplier>("suppliers")) if (s.isSample) await db.remove("suppliers", s.id);
  for (const c of await db.list<ActiveContract>("contracts")) if (c.isSample) await db.remove("contracts", c.id);
  return ok({ ok: true });
}
