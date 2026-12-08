import { z } from "zod";
import { db, newId } from "@/lib/db";
import { body, handle, ok } from "@/lib/api";
import type { ActiveContract, Opportunity } from "@/lib/types";

export const dynamic = "force-dynamic";
export async function GET() {
  return ok(await db.list<ActiveContract>("contracts"));
}
const Create = z.object({ title: z.string().min(2), buyer: z.string().min(2), awardedValue: z.number().min(0), startDate: z.string(), endDate: z.string().optional(), opportunityId: z.string().optional() });
export async function POST(req: Request) {
  return handle(async () => {
    const b = await body(req, Create);
    const c: ActiveContract = { id: newId("ctr_"), ...b, milestones: [], invoices: [], costsIncurred: 0 };
    if (b.opportunityId) {
      const o = await db.get<Opportunity>("opportunities", b.opportunityId);
      if (o) await db.upsert("opportunities", { ...o, pipelineStage: "Awarded", status: "awarded" as const, pipelineEnteredAt: new Date().toISOString() });
    }
    return ok(await db.upsert("contracts", c), 201);
  });
}
