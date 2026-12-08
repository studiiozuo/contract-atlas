import { z } from "zod";
import { db, newId } from "@/lib/db";
import { body, fail, handle, ok } from "@/lib/api";
import { getScored, saveOpportunity } from "@/lib/services";
import { PIPELINE_STAGES, type Opportunity } from "@/lib/types";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const s = await getScored((await params).id);
  return s ? ok(s) : fail("Not found", 404);
}

const Patch = z.object({
  pipelineStage: z.enum(PIPELINE_STAGES).optional(),
  lossReason: z.string().optional(),
  saved: z.boolean().optional(),
  financial: z.record(z.string(), z.unknown()).optional(),
  signals: z.record(z.string(), z.unknown()).optional(),
  status: z.enum(["open", "closed", "cancelled", "awarded", "unknown"]).optional(),
  verificationClass: z.enum(["verified_open", "supplier_registration", "prospect_lead", "predicted"]).optional(),
  markVerified: z.boolean().optional(),
  publishedValue: z.object({ amount: z.number(), basis: z.enum(["ceiling", "obligated", "estimate", "published_award", "unknown"]) }).optional(),
  requirement: z.object({ id: z.string(), compliance: z.enum(["verified_compliant", "pending_verification", "not_compliant", "not_applicable"]), note: z.string().optional() }).optional(),
  addRequirement: z.object({ text: z.string().min(3), mandatory: z.boolean(), category: z.string() }).optional(),
  addDocument: z.object({ name: z.string().min(1), url: z.string().optional(), text: z.string().optional(), kind: z.string().default("other") }).optional(),
  task: z.object({ id: z.string().optional(), title: z.string().optional(), done: z.boolean().optional(), due: z.string().optional(), dependsOn: z.array(z.string()).optional() }).optional(),
  assignedAgent: z.string().optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  return handle(async () => {
    const id = (await params).id;
    const opp = await db.get<Opportunity>("opportunities", id);
    if (!opp) return fail("Not found", 404);
    const b = await body(req, Patch);
    const notes: string[] = [];
    if (b.pipelineStage && b.pipelineStage !== opp.pipelineStage) {
      // Dependency check: cannot mark Submitted without an approved proposal/decision by the founder.
      notes.push(`stage ${opp.pipelineStage ?? "none"} → ${b.pipelineStage}`);
      opp.pipelineStage = b.pipelineStage;
      opp.pipelineEnteredAt = new Date().toISOString();
    }
    if (b.lossReason !== undefined) {
      opp.lossReason = b.lossReason;
      notes.push(`loss reason: ${b.lossReason}`);
    }
    if (b.saved !== undefined) opp.saved = b.saved;
    if (b.financial) {
      opp.financial = { ...opp.financial, ...(b.financial as Partial<Opportunity["financial"]>) };
      notes.push("financial inputs updated");
    }
    if (b.signals) opp.signals = { ...opp.signals, ...(b.signals as Partial<Opportunity["signals"]>), restricted: opp.signals.restricted, restrictedReason: opp.signals.restrictedReason };
    if (b.status) opp.status = b.status;
    if (b.verificationClass) {
      if (b.verificationClass === "verified_open" && !opp.sourceUrl) return fail("Add the official source URL before marking verified");
      opp.verificationClass = b.verificationClass;
      notes.push(`class → ${b.verificationClass}`);
    }
    if (b.markVerified) {
      opp.lastVerifiedAt = new Date().toISOString();
      notes.push("re-verified on source by founder");
    }
    if (b.publishedValue) opp.publishedValue = b.publishedValue;
    if (b.requirement) {
      opp.requirements = opp.requirements.map((r) => (r.id === b.requirement!.id ? { ...r, compliance: b.requirement!.compliance, complianceNote: b.requirement!.note ?? r.complianceNote } : r));
      notes.push(`requirement ${b.requirement.id} → ${b.requirement.compliance}`);
    }
    if (b.addRequirement)
      opp.requirements.push({ id: newId("req_"), text: b.addRequirement.text, mandatory: b.addRequirement.mandatory, category: b.addRequirement.category as Opportunity["requirements"][number]["category"], compliance: "pending_verification" });
    if (b.addDocument) {
      opp.documents.push({ id: newId("doc_"), name: b.addDocument.name, url: b.addDocument.url, text: b.addDocument.text?.slice(0, 500_000), kind: b.addDocument.kind as Opportunity["documents"][number]["kind"], addedAt: new Date().toISOString() });
      notes.push(`document added: ${b.addDocument.name}`);
    }
    if (b.task) {
      if (b.task.id) opp.tasks = opp.tasks.map((t) => (t.id === b.task!.id ? { ...t, ...b.task, id: t.id, title: b.task!.title ?? t.title } : t));
      else if (b.task.title) opp.tasks.push({ id: newId("tsk_"), title: b.task.title, done: false, due: b.task.due, dependsOn: b.task.dependsOn });
      const t = b.task.id && opp.tasks.find((x) => x.id === b.task!.id);
      if (t && t.done && t.dependsOn?.some((d) => !opp.tasks.find((x) => x.id === d)?.done)) return fail("This task depends on unfinished tasks");
    }
    if (b.assignedAgent !== undefined) opp.assignedAgent = b.assignedAgent;
    await saveOpportunity(opp, "founder", "updated", notes.join("; ") || undefined);
    return ok(await getScored(id));
  });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  await db.remove("opportunities", (await params).id);
  return ok({ ok: true });
}
