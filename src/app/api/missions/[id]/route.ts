import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { body, fail, handle, ok } from "@/lib/api";
import type { Approval } from "@/lib/types";
import { BEAUMONT, CO_EMAIL, COMPLIANCE, RFQ_TEMPLATE } from "@/lib/missions/beaumont";
import { getMission, nowIso, saveMission, slug, STAGES, SUPPLIER_STATUSES, type MissionState } from "@/lib/missions/state";

const MISSIONS = new Set<string>([BEAUMONT.id]);
const evidence = z.string().trim().min(8, "Describe the evidence (at least a few words)").max(2000);

const Line = z.object({ clin: z.string(), qty: z.number().int().nonnegative(), supplierUnitCost: z.number().nonnegative(), priceDecimals: z.number().int().min(0).max(6), costVerified: z.boolean() });
const Pricing = z.object({
  lines: z.array(Line).min(1).max(20), weeks: z.number().int().min(1).max(260), freightPerWeek: z.number().nonnegative(), insurance: z.number().nonnegative(), admin: z.number().nonnegative(),
  financingRatePct: z.number().min(0).max(100), contingencyPct: z.number().min(0).max(100), marginPct: z.number().min(0).max(90),
  supplierTermsDays: z.number().int().min(0).max(365), govPayDays: z.number().int().min(0).max(365), deposit: z.number().nonnegative(), cashAvailable: z.number().nonnegative(), committedFinancing: z.number().nonnegative(),
});
// Research import: the documented GrokBot / external research schema (docs/RESEARCH_IMPORT.md).
const ResearchSupplier = z.object({
  name: z.string().min(2).max(200), website: z.string().url().optional(), address: z.string().max(300).optional(), city: z.string().max(100).optional(), state: z.string().max(40).optional(),
  phone: z.string().max(60).optional(), email: z.string().email().optional(), contactPerson: z.string().max(200).optional(), products: z.array(z.string().max(200)).max(50).optional(),
  certifications: z.array(z.string().max(200)).max(20).optional(), confidence: z.enum(["high", "medium", "low"]).optional(), sources: z.array(z.string().url()).min(1, "Every supplier needs at least one source URL").max(20),
});
const Research = z.object({
  missionId: z.string().min(1).max(100), opportunityId: z.string().max(100).optional(), agent: z.string().max(100).default("GrokBot"),
  findings: z.array(z.object({ claim: z.string().min(3).max(2000), sources: z.array(z.string().url()).max(20).default([]), confidence: z.enum(["high", "medium", "low"]).default("low") })).max(200).default([]),
  suppliers: z.array(ResearchSupplier).max(200).default([]), unknown: z.array(z.string().max(500)).max(100).default([]), nextActions: z.array(z.string().max(500)).max(50).default([]),
});

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pricing"), inputs: Pricing }),
  z.object({ action: z.literal("compliance"), rowId: z.string(), status: z.enum(["verified_compliant", "pending_verification", "clarification_required", "noncompliant", "not_applicable"]), evidence: z.string().max(2000).optional() }),
  z.object({ action: z.literal("supplierStatus"), supplierId: z.string(), status: z.enum(SUPPLIER_STATUSES), evidence: z.string().max(2000).optional() }),
  z.object({ action: z.literal("quote"), supplierId: z.string(), clin: z.enum(["0001", "0002", "0003"]), unitCost: z.number().positive(), unitBasis: z.string().min(2).max(100), deliveryIncluded: z.boolean(), validUntil: z.string().max(20).optional(), documentRef: z.string().trim().min(3, "Name the written quote (file name or email date and sender)").max(300), note: z.string().max(1000).optional() }),
  z.object({ action: z.literal("draftRfq"), supplierId: z.string(), to: z.string().max(200).optional(), personalize: z.string().max(2000).optional() }),
  z.object({ action: z.literal("draftCoQuestions") }),
  z.object({ action: z.literal("stage"), stage: z.enum(STAGES), evidence, impact: z.string().max(500).optional() }),
  z.object({ action: z.literal("research"), data: Research }),
]);

const OWNER_ONLY_STAGES = new Set(["Supplier RFQ approved", "Supplier RFQ sent", "Owner approval", "Bid submitted", "Supplier commitment verified", "Funding feasibility verified", "Purchase order preparation", "Payment received"]);

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await params).id;
    if (!MISSIONS.has(id)) return fail("Unknown mission", 404);
    return ok(await getMission(id));
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await params).id;
    if (!MISSIONS.has(id)) return fail("Unknown mission", 404);
    const a = await body(req, Action);
    const s = await getMission(id);
    const at = nowIso();
    const log = (actor: string, action: string, detail?: string, sources?: string[]) => s.activity.unshift({ at, actor, action, detail, sources });
    const sup = (sid: string) => s.suppliers.find((x) => x.id === sid);

    switch (a.action) {
      case "pricing": {
        s.pricing = { ...a.inputs, savedAt: at };
        log("Owner", "Saved the pricing model", `Margin ${a.inputs.marginPct}%, ${a.inputs.lines.filter((l) => l.costVerified).length} of ${a.inputs.lines.length} costs from written quotes`);
        break;
      }
      case "compliance": {
        const row = COMPLIANCE.find((r) => r.id === a.rowId);
        if (!row) return fail("Unknown requirement", 404);
        if ((a.status === "verified_compliant" || a.status === "not_applicable") && (!a.evidence || a.evidence.trim().length < 8)) return fail("Marking a requirement resolved needs the evidence: what you checked and where.");
        s.compliance[a.rowId] = { status: a.status, evidence: a.evidence, at };
        log("Owner", `Compliance: ${row.requirement.slice(0, 80)}`, `${a.status.replace(/_/g, " ")}${a.evidence ? ` — ${a.evidence}` : ""}`);
        break;
      }
      case "supplierStatus": {
        const x = sup(a.supplierId);
        if (!x) return fail("Unknown supplier", 404);
        const needs = ["contact_verified", "qualified", "approved", "rejected"].includes(a.status);
        if (needs && (!a.evidence || a.evidence.trim().length < 8)) return fail(`Setting a supplier to “${a.status.replace(/_/g, " ")}” needs evidence.`);
        if (a.status === "quote_received" && !x.quotes.some((q) => q.written)) return fail("Record the written quote first.");
        if (a.status === "approved" && !x.quotes.some((q) => q.written)) return fail("A supplier can only be approved after a written quote is recorded.");
        x.status = a.status; x.statusEvidence = a.evidence;
        log(a.status === "approved" || a.status === "rejected" ? "Owner" : "Manufacturer Qualification", `${x.name}: ${a.status.replace(/_/g, " ")}`, a.evidence);
        break;
      }
      case "quote": {
        const x = sup(a.supplierId);
        if (!x) return fail("Unknown supplier", 404);
        x.quotes.push({ id: randomUUID(), clin: a.clin, unitCost: a.unitCost, unitBasis: a.unitBasis, deliveryIncluded: a.deliveryIncluded, validUntil: a.validUntil, documentRef: a.documentRef, written: true, receivedAt: at, note: a.note });
        if (x.status !== "approved") x.status = "quote_received";
        log("Supplier Negotiator", `Recorded a written quote from ${x.name}`, `CLIN ${a.clin}: $${a.unitCost} ${a.unitBasis}${a.deliveryIncluded ? ", delivered" : ", delivery extra"} (${a.documentRef})`);
        break;
      }
      case "draftRfq": {
        const x = sup(a.supplierId);
        if (!x) return fail("Unknown supplier", 404);
        const greeting = `Hello${x.contact && !/line|only|directory/i.test(x.contact) ? ` ${x.contact.split(/[,(]/)[0].trim()}` : ""},`;
        const extra = a.personalize ? `\n${a.personalize}\n` : "";
        const ap: Approval = {
          id: randomUUID(), kind: "communication", agentId: "supplier-negotiator", opportunityId: BEAUMONT.id,
          title: `Supplier RFQ to ${x.name}: ${RFQ_TEMPLATE.subject}`, content: `Subject: ${RFQ_TEMPLATE.subject}\n\n${RFQ_TEMPLATE.body(greeting, extra)}`,
          to: a.to || x.email || undefined, status: "pending", createdAt: at,
        };
        await db.upsert("approvals", ap);
        x.rfqApprovalId = ap.id;
        log("Supplier Negotiator", `Drafted an RFQ to ${x.name} for your approval`, "Not sent. Approve it in the Approval queue, then send it from your own email.");
        break;
      }
      case "draftCoQuestions": {
        const ap: Approval = { id: randomUUID(), kind: "communication", agentId: "contracting-officer-liaison", opportunityId: BEAUMONT.id, title: `Questions to the contracting officer: ${CO_EMAIL.subject}`, content: `To: ${BEAUMONT.contacts[0].email}\nCc: ${BEAUMONT.contacts[1].email}\nSubject: ${CO_EMAIL.subject}\n\n${CO_EMAIL.body()}`, to: BEAUMONT.contacts[0].email, status: "pending", createdAt: at };
        await db.upsert("approvals", ap);
        s.coQuestionsApprovalId = ap.id;
        log("Contracting Officer Liaison", "Drafted written questions for the contracting officer", "Set-aside conflict, single award, weekly quantities, samples, payment terms. Not sent.");
        break;
      }
      case "stage": {
        if (s.stages.some((e) => e.stage === a.stage)) return fail("That stage is already recorded.");
        const actor = OWNER_ONLY_STAGES.has(a.stage) ? "Owner" : "Owner (recorded)";
        s.stages.push({ stage: a.stage, at, actor, evidence: a.evidence, impact: a.impact });
        log(actor, `Pipeline: ${a.stage}`, a.evidence);
        break;
      }
      case "research": {
        const d = a.data;
        let added = 0;
        for (const r of d.suppliers) {
          const sid = slug(r.name);
          if (s.suppliers.some((x) => x.id === sid)) continue; // no duplicate supplier records
          s.suppliers.push({ id: sid, name: r.name, website: r.website, address: r.address, city: r.city, state: r.state, phone: r.phone, email: r.email, contact: r.contactPerson, fit: r.products?.join(", "), kosherCert: r.certifications?.join("; ") ?? null, sources: r.sources, status: "discovered", origin: `${d.agent} research import ${d.missionId} (unverified)`, quotes: [], notes: r.confidence ? `Reported confidence: ${r.confidence}` : undefined });
          added++;
        }
        s.research.unshift({ id: d.missionId, at, source: d.agent, claims: d.findings.length, suppliers: added });
        log("Incumbent Intelligence", `Imported research ${d.missionId} from ${d.agent}`, `${d.findings.length} findings and ${added} new suppliers, all unverified until checked${d.unknown.length ? `. Unknown: ${d.unknown.slice(0, 3).join("; ")}` : ""}`, d.findings.flatMap((f) => f.sources).slice(0, 10));
        break;
      }
    }
    s.activity = s.activity.slice(0, 500);
    return ok(await saveMission(s as MissionState));
  });
}
