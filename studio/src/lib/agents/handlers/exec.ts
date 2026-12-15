import "server-only";
import { z } from "zod";
import { db, nowIso } from "../../db";
import type { AgentRun, Report } from "../../types";
import { getSettings, spend } from "../../services";
import { computeMetrics, recommendations } from "../../metrics";
import { aiConfigured, structured } from "../../integrations/claude";
import { usd } from "../../engine/pricing";
import { startWorkflow } from "../runner";
import type { Handler } from "./index";

// ================================================================== 01 Chief Intelligence Officer
const dailyWorkflow: Handler = async (input, ctx) => {
  const settings = await getSettings();
  const month = await spend();
  if (month >= settings.monthlyBudgetUsd) return { summary: `Not started: monthly budget used (${usd(month, 2)} of ${usd(settings.monthlyBudgetUsd)})` };
  // The CIO's job here is assignment: it queues the 13-step chain; each agent then runs in order.
  const id = await startWorkflow(input.trigger === "schedule" ? "schedule" : "manual", input.slot as string | undefined);
  ctx.log("info", `Workflow ${id} queued`);
  return { summary: `Daily workflow queued (${id})` };
};

const ExecSummary = z.object({ headline: z.string(), priorities: z.array(z.string()).max(5) });

const executiveReport: Handler = async (_input, ctx) => {
  const m = await computeMetrics();
  const recs = recommendations(m);
  const date = nowIso().slice(0, 10);
  const runs = (await db.list<AgentRun>("agent_runs")).filter((r) => r.startedAt.startsWith(date));
  const settings = await getSettings();
  const lines = [
    `# Executive intelligence report — ${date}`,
    `## Today`,
    `- New leads: **${m.newToday}** (target ${settings.dailyTargets.discovered})`,
    `- Qualified leads (70+): **${m.qualified}** · high priority (80+): **${m.highPriority}** · elite: **${m.elite}**`,
    `- Verified contacts: ${m.verifiedContacts} · buying signals (60 days): ${m.activeSignals} (${m.confirmedSignals} confirmed)`,
    `- Proposals: ${m.proposalsGenerated} · outreach approved/sent: ${m.outreachApproved}/${m.outreachSent} · responses: ${m.responses} · meetings: ${m.meetings}`,
    `## Money`,
    `- Contracts signed: ${m.contractsSigned} · revenue collected: ${usd(m.revenueCollected)} · MRR: ${usd(m.mrr)}`,
    `- Open pipeline (estimates): ${usd(m.pipelineValue)} · weighted: ${usd(m.weightedPipeline)}`,
    `- Agent spend this month: ${usd(m.agentCostMonth, 2)} of ${usd(settings.monthlyBudgetUsd)} budget`,
    `## Agent activity today`,
    runs.length ? runs.map((r) => `- ${r.agentId}/${r.task}: ${r.status}${r.summary ? ` — ${r.summary}` : ""}`).join("\n") : "- No agent runs today",
    `## Recommendations (from the data above)`,
    recs.map((r) => `- ${r}`).join("\n"),
  ];
  let by: Report["generatedBy"] = "rules";
  if (aiConfigured() && m.totalLeads > 0) {
    try {
      const { data } = await structured({ agentId: "cio", system: "You are the Chief Intelligence Officer of a one-person animation studio. Summarise the day's numbers in one headline and up to five concrete priorities. Use only the numbers given.", prompt: lines.join("\n"), schema: ExecSummary });
      lines.splice(1, 0, `> ${data.headline}`, `### Priorities`, data.priorities.map((p, i) => `${i + 1}. ${p}`).join("\n"));
      by = "ai";
    } catch {
      /* rules-only report */
    }
  }
  const report: Report = { id: `exec_${date}`, kind: "executive", date, markdown: lines.join("\n\n"), metrics: { totalLeads: m.totalLeads, qualified: m.qualified, revenue: m.revenueCollected, pipeline: m.pipelineValue, spend: m.agentCostMonth }, recommendations: recs, generatedBy: by, createdAt: nowIso() };
  await db.upsert("reports", report);
  ctx.created();
  return { summary: `Executive report for ${date}` };
};

// ================================================================== 15 Revenue & performance
const analyze: Handler = async (_input, ctx) => {
  const m = await computeMetrics();
  const recs = recommendations(m);
  const date = nowIso().slice(0, 10);
  const md = [
    `# Revenue & performance — ${date}`,
    `| Metric | Value |\n|---|---|\n| Leads | ${m.totalLeads} |\n| Discovered→qualified | ${m.conversion.discoveredToQualified}% |\n| Qualified→contacted | ${m.conversion.qualifiedToContacted}% |\n| Contacted→responded | ${m.conversion.contactedToResponded}% |\n| Responded→meeting | ${m.conversion.respondedToMeeting}% |\n| Meeting→contract | ${m.conversion.meetingToContract}% |\n| Average contract value | ${usd(m.avgContractValue)} |\n| Cost per qualified lead | ${usd(m.costPerQualified, 2)} |\n| Client acquisition cost | ${usd(m.clientAcquisitionCost, 2)} |\n| Production expenses | ${usd(m.productionCost)} |\n| Gross profit | ${usd(m.grossProfit)} |\n| MRR | ${usd(m.mrr)} |\n| Agent spend (all time) | ${usd(m.agentCostTotal, 2)} |`,
    `## Recommendations`,
    recs.map((r) => `- ${r}`).join("\n"),
  ].join("\n\n");
  await db.upsert<Report>("reports", { id: `rev_${date}`, kind: "revenue", date, markdown: md, metrics: { revenue: m.revenueCollected, mrr: m.mrr, cac: m.clientAcquisitionCost }, recommendations: recs, generatedBy: "rules", createdAt: nowIso() });
  ctx.created();
  return { summary: `${recs.length} recommendations` };
};

export const EXEC_HANDLERS: Record<string, Record<string, Handler>> = {
  cio: { daily_workflow: dailyWorkflow, executive_report: executiveReport },
  revenue: { analyze },
};
