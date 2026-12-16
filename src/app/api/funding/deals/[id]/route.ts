import { z } from "zod";
import { body, fail, ok } from "@/lib/api";
import { aiConfigured } from "@/lib/ai/claude";
import { db } from "@/lib/db";
import { kick } from "@/lib/funding/heartbeat";
import { guarded } from "@/lib/funding/http";
import { enqueueOnce } from "@/lib/funding/queue";
import { addTask, audit, getDeal, getLead, listTasks, saveDeal, saveLead } from "@/lib/funding/repo";
import { archiveDeal, moveStage } from "@/lib/funding/service";
import { DEAL_STAGES, type ClosingTask } from "@/lib/funding/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Evidence = z.object({
  kind: z.enum(["signed_document", "written_commitment", "bank_confirmation", "founder_confirmation"]),
  reference: z.string().trim().min(3).max(500),
  amount: z.number().positive(),
  confirmedByFounder: z.literal(true),
});

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), stage: z.enum(DEAL_STAGES), reason: z.string().max(300).optional(), evidence: Evidence.optional() }),
  z.object({ action: z.literal("archive"), status: z.enum(["declined", "inactive"]), reason: z.string().max(300).optional() }),
  z.object({ action: z.literal("prepare") }),
  z.object({
    action: z.literal("update"),
    potentialAmount: z.number().nonnegative().nullable().optional(),
    structure: z.string().max(300).optional(),
    nextAction: z.string().max(300).optional(),
    nextActionDue: z.string().nullable().optional(),
    decisionDeadline: z.string().nullable().optional(),
    expectedCloseDate: z.string().nullable().optional(),
    decisionMaker: z.string().max(200).optional(),
  }),
  z.object({ action: z.literal("addTask"), title: z.string().trim().min(2).max(300), kind: z.enum(["document", "question", "objection", "meeting", "legal", "follow_up", "other"]).default("other"), due: z.string().optional() }),
  z.object({ action: z.literal("toggleTask"), taskId: z.string() }),
  z.object({ action: z.literal("docStatus"), name: z.string(), status: z.enum(["missing", "drafting", "ready", "sent"]) }),
  z.object({ action: z.literal("objection"), text: z.string().trim().min(2).max(1000), response: z.string().max(3000).optional(), status: z.enum(["open", "addressed"]).default("open") }),
]);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const id = (await params).id;
    const d = await getDeal(id);
    if (!d) return fail("Deal not found", 404);
    const b = await body(req, Action);
    switch (b.action) {
      case "move":
        await moveStage(id, b.stage, "founder", { reason: b.reason ?? "Moved by founder", evidence: b.evidence });
        break;
      case "archive":
        await archiveDeal(id, b.status, "founder", b.reason);
        break;
      case "prepare":
        if (!aiConfigured()) return fail("Deal preparation needs ANTHROPIC_API_KEY", 409);
        await enqueueOnce("deal-closer", "prepare", { dealId: id });
        kick(1);
        break;
      case "update": {
        const n = { ...d };
        if (b.potentialAmount !== undefined) n.potentialAmount = b.potentialAmount ?? undefined;
        if (b.structure !== undefined) n.structure = b.structure;
        if (b.nextAction !== undefined) n.nextAction = b.nextAction;
        if (b.nextActionDue !== undefined) n.nextActionDue = b.nextActionDue ?? undefined;
        if (b.decisionDeadline !== undefined) n.decisionDeadline = b.decisionDeadline ?? undefined;
        if (b.expectedCloseDate !== undefined) n.expectedCloseDate = b.expectedCloseDate ?? undefined;
        if (b.decisionMaker !== undefined) n.decisionMaker = b.decisionMaker;
        await saveDeal(n);
        if (b.nextAction !== undefined) {
          const lead = await getLead(d.leadId);
          if (lead) await saveLead({ ...lead, nextAction: b.nextAction });
        }
        await audit("founder", "deal.update", "deal", id);
        break;
      }
      case "addTask":
        await addTask(id, b.title, b.kind, "founder", b.due);
        break;
      case "toggleTask": {
        const t = (await listTasks()).find((x) => x.id === b.taskId && x.dealId === id);
        if (!t) return fail("Task not found", 404);
        await db.upsert<ClosingTask>("closing_tasks", { ...t, status: t.status === "open" ? "done" : "open", updatedAt: new Date().toISOString() });
        break;
      }
      case "docStatus":
        await saveDeal({ ...d, requiredDocuments: d.requiredDocuments.some((x) => x.name === b.name) ? d.requiredDocuments.map((x) => (x.name === b.name ? { ...x, status: b.status } : x)) : [...d.requiredDocuments, { name: b.name, status: b.status }] });
        break;
      case "objection": {
        const exists = d.objections.some((o) => o.text === b.text);
        await saveDeal({ ...d, objections: exists ? d.objections.map((o) => (o.text === b.text ? { ...o, response: b.response ?? o.response, status: b.status } : o)) : [...d.objections, { text: b.text, response: b.response, status: b.status }] });
        break;
      }
    }
    return ok({ deal: await getDeal(id) });
  });
}
