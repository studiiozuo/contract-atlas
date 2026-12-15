import { z } from "zod";
import { body, fail, handle, ok } from "@/lib/api";
import { db, newId, nowIso } from "@/lib/db";
import { loadProfile, rescore } from "@/lib/leads";
import { runAgent } from "@/lib/agents/runner";
import { createProposal, draftOutreach, generateConcepts, matchFor, scheduleFollowUps } from "@/lib/agents/handlers/sales";
import { activity, setStage } from "@/lib/services";
import type { Communication, FollowUp } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Action = z.object({
  action: z.enum(["refresh", "research_contacts", "rescore", "concepts", "proposal", "outreach", "pipeline", "contacted", "followup", "competitors", "funding", "social", "match"]),
  packageId: z.string().max(40).optional(),
  dueAt: z.string().max(40).optional(),
  note: z.string().max(500).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await params).id;
    const p = await loadProfile(id);
    if (!p) return fail("Not found", 404);
    const a = await body(req, Action);
    const research = (agent: string, task: string) => {
      if (p.company.demo) throw new Error("Demonstration records are fictional — live research is disabled for them");
      return runAgent(agent, task, { companyId: id });
    };
    switch (a.action) {
      case "refresh": {
        const r = await research("website", "audit");
        await runAgent("social", "audit", { companyId: id });
        return ok({ run: r });
      }
      case "research_contacts":
        return ok({ run: await research("decision_makers", "research") });
      case "funding":
        return ok({ run: await research("funding", "research") });
      case "competitors":
        return ok({ run: await research("competitor", "analyze") });
      case "social":
        return ok({ run: await research("social", "audit") });
      case "rescore":
        return ok({ score: await rescore(id) });
      case "concepts":
        return ok({ concepts: await generateConcepts(id) });
      case "match":
        return ok({ matches: await matchFor(id) });
      case "proposal":
        if (!p.company.portfolioMatches) await matchFor(id);
        return ok({ proposal: await createProposal(id, { packageId: a.packageId }) });
      case "outreach":
        if (!p.company.portfolioMatches) await matchFor(id);
        return ok({ drafts: await draftOutreach(id) });
      case "pipeline":
        return ok({ company: await setStage(id, p.company.stage === "new" || p.company.stage === "researching" ? "qualified" : p.company.stage) });
      case "contacted": {
        await db.upsert<Communication>("communication_history", { id: newId("cm_"), companyId: id, direction: "outbound", channel: "other", summary: a.note ?? "Marked as contacted manually", outcome: "sent", at: nowIso() });
        await setStage(id, "contacted", { onlyForward: true });
        await scheduleFollowUps(id);
        return ok({ ok: true });
      }
      case "followup": {
        const f: FollowUp = { id: newId("fu_"), companyId: id, dueAt: a.dueAt ? new Date(a.dueAt).toISOString() : new Date(Date.now() + 3 * 86_400_000).toISOString(), note: a.note ?? "Follow up", status: "scheduled", createdAt: nowIso() };
        await db.upsert("follow_ups", f);
        await activity("crm", `Follow-up scheduled for ${p.company.name} on ${f.dueAt.slice(0, 10)}`, { companyId: id });
        return ok({ followUp: f });
      }
    }
  });
}
