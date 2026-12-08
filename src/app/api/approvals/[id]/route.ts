import { z } from "zod";
import { db } from "@/lib/db";
import { body, fail, handle, ok } from "@/lib/api";
import type { Approval, ProposalDoc } from "@/lib/types";

const Decide = z.object({ status: z.enum(["approved", "rejected"]), note: z.string().optional(), content: z.string().optional() });

// Approving a communication does NOT send it. The founder sends it from their own mail client
// (or a Gmail integration can be added that sends only approved items).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const a = await db.get<Approval>("approvals", (await params).id);
    if (!a) return fail("Not found", 404);
    const b = await body(req, Decide);
    const next: Approval = { ...a, status: b.status, note: b.note, content: b.content ?? a.content, decidedAt: new Date().toISOString() };
    await db.upsert("approvals", next);
    if (a.kind === "proposal" && a.opportunityId) {
      const docs = await db.list<ProposalDoc>("proposals");
      const doc = docs.find((d) => d.opportunityId === a.opportunityId && a.title.includes(d.title));
      if (doc) await db.upsert("proposals", { ...doc, status: b.status === "approved" ? "approved" : "draft" });
    }
    return ok(next);
  });
}
