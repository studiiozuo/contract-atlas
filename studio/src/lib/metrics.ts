import "server-only";
// Every dashboard number is computed here from stored records. Demonstration records are counted
// separately and excluded from "real" metrics unless the operator chooses to include them.
import { db } from "./db";
import { spend } from "./services";
import { STAGE_PROBABILITY, PIPELINE_STAGES, type AgentRun, type ApiUsage, type BuyingSignal, type Communication, type Company, type Contact, type Contract, type CreativeConcept, type OperatingExpense, type OutreachMessage, type Payment, type ProductionProject, type Proposal, type PipelineStage } from "./types";

export interface Metrics {
  includesDemo: boolean;
  demoRecords: number;
  totalLeads: number;
  newToday: number;
  qualified: number;
  elite: number;
  highPriority: number;
  verifiedContacts: number;
  activeSignals: number;
  confirmedSignals: number;
  proposalsGenerated: number;
  outreachApproved: number;
  outreachSent: number;
  responses: number;
  meetings: number;
  contractsSigned: number;
  revenueCollected: number;
  pipelineValue: number;
  weightedPipeline: number;
  mrr: number;
  agentCostMonth: number;
  agentCostTotal: number;
  operatingExpensesMonth: number;
  productionCost: number;
  grossProfit: number;
  avgContractValue: number;
  costPerQualified: number;
  clientAcquisitionCost: number;
  conversion: { discoveredToQualified: number; qualifiedToContacted: number; contactedToResponded: number; respondedToMeeting: number; meetingToContract: number; overall: number };
  discoveryByDay: { day: string; discovered: number; qualified: number }[];
  revenueByMonth: { month: string; revenue: number; contracts: number }[];
  funnel: { stage: string; count: number }[];
  byIndustry: { industry: string; leads: number; avgScore: number; qualified: number; won: number; revenue: number }[];
  byCountry: { country: string; leads: number }[];
  pipelineByStage: { stage: PipelineStage; count: number; value: number; weighted: number }[];
  agentPerformance: { agentId: string; runs: number; records: number; cost: number; failures: number }[];
  tierCounts: Record<string, number>;
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

export async function computeMetrics(opts: { includeDemo?: boolean } = {}): Promise<Metrics> {
  const [companiesAll, contactsAll, signalsAll, proposalsAll, outreachAll, commsAll, contractsAll, paymentsAll, productionAll, runs, usage, expensesAll, conceptsAll] = await Promise.all([
    db.list<Company>("companies"), db.list<Contact>("contacts"), db.list<BuyingSignal>("buying_signals"), db.list<Proposal>("proposals"),
    db.list<OutreachMessage>("outreach_messages"), db.list<Communication>("communication_history"), db.list<Contract>("contracts"),
    db.list<Payment>("payments"), db.list<ProductionProject>("production_projects"), db.list<AgentRun>("agent_runs"), db.list<ApiUsage>("api_usage"),
    db.list<OperatingExpense>("operating_expenses"), db.list<CreativeConcept>("creative_concepts"),
  ]);
  const inc = opts.includeDemo ?? false;
  const keep = <T extends { demo?: boolean }>(xs: T[]) => (inc ? xs : xs.filter((x) => !x.demo));
  const demoRecords = [companiesAll, contactsAll, signalsAll, proposalsAll, contractsAll, paymentsAll].reduce((s, xs) => s + xs.filter((x) => x.demo).length, 0);
  const companies = keep(companiesAll);
  const contacts = keep(contactsAll);
  const signals = keep(signalsAll);
  const proposals = keep(proposalsAll);
  const outreach = keep(outreachAll);
  const comms = keep(commsAll);
  const contracts = keep(contractsAll);
  const payments = keep(paymentsAll);
  const production = keep(productionAll);
  const expenses = keep(expensesAll);
  void conceptsAll;

  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const idx = (s: PipelineStage) => PIPELINE_STAGES.indexOf(s);
  const reached = (c: Company, s: PipelineStage) => c.stage !== "closed_lost" && idx(c.stage) >= idx(s);
  const qualified = companies.filter((c) => (c.score ?? 0) >= 70);
  const contactedCos = companies.filter((c) => reached(c, "contacted") || comms.some((m) => m.companyId === c.id && m.direction === "outbound"));
  const respondedCos = companies.filter((c) => reached(c, "responded") || comms.some((m) => m.companyId === c.id && m.direction === "inbound"));
  const meetingCos = companies.filter((c) => reached(c, "meeting_booked") || comms.some((m) => m.companyId === c.id && m.outcome === "meeting"));
  const wonIds = new Set(contracts.filter((k) => k.status !== "cancelled").map((k) => k.companyId));

  const revenueCollected = payments.reduce((s, p) => s + p.amountUsd, 0);
  const open = companies.filter((c) => !["contract_signed", "production_started", "completed", "closed_lost"].includes(c.stage));
  const pipelineByStage = PIPELINE_STAGES.map((stage) => {
    const xs = companies.filter((c) => c.stage === stage);
    const value = xs.reduce((s, c) => s + (c.estimatedValueUsd ?? 0), 0);
    return { stage, count: xs.length, value, weighted: Math.round(value * STAGE_PROBABILITY[stage]) };
  });
  const pipelineValue = open.reduce((s, c) => s + (c.estimatedValueUsd ?? 0), 0);
  const weightedPipeline = pipelineByStage.filter((p) => !["contract_signed", "production_started", "completed", "closed_lost"].includes(p.stage)).reduce((s, p) => s + p.weighted, 0);
  const mrr = contracts.filter((k) => k.status === "active").reduce((s, k) => s + (k.recurringMonthlyUsd ?? 0), 0);
  const agentCostMonth = inc ? usage.filter((u) => u.at.startsWith(month)).reduce((s, u) => s + u.costUsd, 0) : await spend();
  const agentCostTotal = usage.reduce((s, u) => s + u.costUsd, 0);
  const operatingExpensesMonth = expenses.filter((e) => e.incurredOn.startsWith(month) || e.recurring).reduce((s, e) => s + e.amountUsd, 0);
  const productionCost = production.reduce((s, p) => s + p.costUsd, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amountUsd, 0) + agentCostTotal;

  const days: Metrics["discoveryByDay"] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const xs = companies.filter((c) => c.discoveredAt.startsWith(d));
    days.push({ day: d.slice(5), discovered: xs.length, qualified: xs.filter((c) => (c.score ?? 0) >= 70).length });
  }
  const months: Metrics["revenueByMonth"] = [];
  for (let i = 11; i >= 0; i--) {
    const dt = new Date();
    dt.setUTCDate(1);
    dt.setUTCMonth(dt.getUTCMonth() - i);
    const m = dt.toISOString().slice(0, 7);
    months.push({ month: m, revenue: payments.filter((p) => p.receivedOn.startsWith(m)).reduce((s, p) => s + p.amountUsd, 0), contracts: contracts.filter((k) => k.signedOn.startsWith(m)).length });
  }
  const industries = [...new Set(companies.map((c) => c.industry))];
  const byIndustry = industries
    .map((industry) => {
      const xs = companies.filter((c) => c.industry === industry);
      const scored = xs.filter((c) => c.score !== undefined);
      return {
        industry,
        leads: xs.length,
        avgScore: scored.length ? Math.round(scored.reduce((s, c) => s + (c.score ?? 0), 0) / scored.length) : 0,
        qualified: xs.filter((c) => (c.score ?? 0) >= 70).length,
        won: xs.filter((c) => wonIds.has(c.id)).length,
        revenue: payments.filter((p) => xs.some((c) => c.id === p.companyId)).reduce((s, p) => s + p.amountUsd, 0),
      };
    })
    .sort((a, b) => b.leads - a.leads);
  const countries = new Map<string, number>();
  for (const c of companies) countries.set(c.country || "Unknown", (countries.get(c.country || "Unknown") ?? 0) + 1);
  const agentIds = [...new Set(runs.map((r) => r.agentId))];
  const tierCounts: Record<string, number> = { elite: 0, immediate: 0, high: 0, qualified: 0, nurture: 0, low: 0, unscored: 0 };
  for (const c of companies) tierCounts[c.tier ?? "unscored"]++;
  const won = wonIds.size;
  // Funnel cohorts are nested (anyone at a later stage counts as having passed every earlier one),
  // so stage-to-stage conversion can never exceed 100%.
  const ids = (xs: Company[]) => new Set(xs.map((c) => c.id));
  const fWon = new Set(wonIds);
  const fMeeting = new Set([...ids(meetingCos), ...fWon]);
  const fResponded = new Set([...ids(respondedCos), ...fMeeting]);
  const fContacted = new Set([...ids(contactedCos), ...fResponded]);
  const fQualified = new Set([...ids(qualified), ...fContacted]);
  return {
    includesDemo: inc,
    demoRecords,
    totalLeads: companies.length,
    newToday: companies.filter((c) => c.discoveredAt.startsWith(today)).length,
    qualified: qualified.length,
    elite: companies.filter((c) => (c.score ?? 0) >= 95).length,
    highPriority: companies.filter((c) => (c.score ?? 0) >= 80).length,
    verifiedContacts: contacts.filter((c) => c.verification === "verified").length,
    activeSignals: signals.filter((s) => Date.now() - new Date(s.detectedAt).getTime() < 60 * 86_400_000).length,
    confirmedSignals: signals.filter((s) => s.classification === "confirmed").length,
    proposalsGenerated: proposals.length,
    outreachApproved: outreach.filter((m) => m.status === "approved" || m.status === "sent").length,
    outreachSent: outreach.filter((m) => m.status === "sent").length,
    responses: respondedCos.length,
    meetings: meetingCos.length,
    contractsSigned: contracts.filter((k) => k.status !== "cancelled").length,
    revenueCollected,
    pipelineValue,
    weightedPipeline,
    mrr,
    agentCostMonth,
    agentCostTotal,
    operatingExpensesMonth,
    productionCost,
    grossProfit: revenueCollected - productionCost,
    avgContractValue: contracts.length ? Math.round(contracts.reduce((s, k) => s + k.valueUsd, 0) / contracts.length) : 0,
    costPerQualified: qualified.length ? Math.round((agentCostTotal / qualified.length) * 100) / 100 : 0,
    clientAcquisitionCost: won ? Math.round((totalExpenses / won) * 100) / 100 : 0,
    conversion: {
      discoveredToQualified: pct(fQualified.size, companies.length),
      qualifiedToContacted: pct(fContacted.size, fQualified.size),
      contactedToResponded: pct(fResponded.size, fContacted.size),
      respondedToMeeting: pct(fMeeting.size, fResponded.size),
      meetingToContract: pct(fWon.size, fMeeting.size),
      overall: pct(won, companies.length),
    },
    discoveryByDay: days,
    revenueByMonth: months,
    funnel: [
      { stage: "Discovered", count: companies.length },
      { stage: "Qualified", count: fQualified.size },
      { stage: "Contacted", count: fContacted.size },
      { stage: "Responded", count: fResponded.size },
      { stage: "Meeting", count: fMeeting.size },
      { stage: "Contract", count: won },
    ],
    byIndustry,
    byCountry: [...countries].map(([country, leads]) => ({ country, leads })).sort((a, b) => b.leads - a.leads).slice(0, 12),
    pipelineByStage,
    agentPerformance: agentIds.map((agentId) => {
      const r = runs.filter((x) => x.agentId === agentId);
      return { agentId, runs: r.length, records: r.reduce((s, x) => s + x.recordsCreated, 0), cost: usage.filter((u) => u.agentId === agentId).reduce((s, u) => s + u.costUsd, 0), failures: r.filter((x) => x.status === "failed").length };
    }),
    tierCounts,
  };
}

/** Recommendations grounded only in the computed numbers (Revenue & Performance Agent). */
export function recommendations(m: Metrics): string[] {
  const out: string[] = [];
  if (m.totalLeads < 20) out.push(`Only ${m.totalLeads} leads in the database — run a discovery campaign before judging conversion rates.`);
  const best = m.byIndustry.filter((i) => i.leads >= 5).sort((a, b) => b.avgScore - a.avgScore)[0];
  const worst = m.byIndustry.filter((i) => i.leads >= 5).sort((a, b) => a.avgScore - b.avgScore)[0];
  if (best && worst && best.industry !== worst.industry && best.avgScore - worst.avgScore >= 10)
    out.push(`${best.industry} averages ${best.avgScore} vs ${worst.avgScore} for ${worst.industry}. Shift discovery effort toward ${best.industry}.`);
  const earner = m.byIndustry.filter((i) => i.revenue > 0).sort((a, b) => b.revenue - a.revenue)[0];
  if (earner) out.push(`${earner.industry} produced the most collected revenue ($${earner.revenue.toLocaleString()}). Build more portfolio samples for it.`);
  if (m.qualified > 0 && m.conversion.qualifiedToContacted < 30) out.push(`Only ${m.conversion.qualifiedToContacted}% of qualified leads have been contacted. Clear the Outreach Approval Center before discovering more.`);
  if (m.outreachSent >= 20 && m.conversion.contactedToResponded < 5) out.push(`Reply rate is ${m.conversion.contactedToResponded}% across ${m.outreachSent} sends. Test the short-introduction variant and tighten the verified reference.`);
  if (m.responses >= 5 && m.conversion.respondedToMeeting < 25) out.push(`Responses aren't becoming meetings (${m.conversion.respondedToMeeting}%). Offer the $300 pilot as a low-risk next step.`);
  if (m.verifiedContacts < m.highPriority) out.push(`${m.highPriority} high-priority leads but only ${m.verifiedContacts} verified contacts. Run Decision-Maker research on the top leads.`);
  if (m.agentCostTotal > 0 && m.qualified > 0) out.push(`Cost per qualified lead: $${m.costPerQualified.toFixed(2)}.`);
  const failing = m.agentPerformance.filter((a) => a.runs >= 3 && a.failures / a.runs > 0.3);
  for (const f of failing) out.push(`Agent ${f.agentId} failed ${f.failures} of ${f.runs} runs — check Agent Operations for the error.`);
  const expensive = m.agentPerformance.filter((a) => a.cost > 1 && a.records === 0);
  for (const e of expensive) out.push(`Agent ${e.agentId} spent $${e.cost.toFixed(2)} without creating records — pause it or narrow its queries.`);
  if (m.contractsSigned > 0 && m.mrr === 0) out.push("No recurring revenue yet. Offer signed clients a quarterly season to convert one-off projects into retainers.");
  if (!out.length) out.push("Not enough activity yet for data-driven recommendations.");
  return out;
}
