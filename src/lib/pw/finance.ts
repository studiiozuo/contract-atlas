// Revenue intelligence. Revenue classes are never mixed:
//   estimated (opportunities) · contracted (signed contracts / paid-for orders not yet collected)
//   pending payment (delivered or invoiced, not yet collected) · collected (confirmed payments) · available cash.
// Proposals and unsigned contracts are NEVER revenue.
import type { ApiUsage, Contract, Expense, Invoice, Opportunity, Payment, Project, Refund, Task } from "./types";

export interface FinanceInput {
  payments: Payment[];
  refunds: Refund[];
  expenses: Expense[];
  apiUsage: ApiUsage[];
  contracts: Contract[];
  invoices: Invoice[];
  opportunities: Opportunity[];
  projects: Project[];
}

const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;
const inRange = (at: string, from?: Date, to?: Date) => {
  const t = new Date(at).getTime();
  return (!from || t >= from.getTime()) && (!to || t < to.getTime());
};

/** A payment counts as collected only when confirmed AND backed by a reference (Stripe event, marketplace txn or manual reconciliation id). */
export const isCollected = (p: Payment) => p.status === "confirmed" && !!p.reference.trim();

export function financeSummary(f: FinanceInput, from?: Date, to?: Date) {
  const pays = f.payments.filter((p) => isCollected(p) && inRange(p.at, from, to));
  const refunds = f.refunds.filter((r) => inRange(r.at, from, to));
  const exp = f.expenses.filter((e) => inRange(e.at, from, to));
  const api = f.apiUsage.filter((u) => !u.simulated && inRange(u.at, from, to));

  const gross = sum(pays.map((p) => p.grossUsd));
  const refundTotal = sum(refunds.map((r) => r.amountUsd));
  const marketplaceFees = sum(pays.map((p) => p.marketplaceFeeUsd));
  const processingFees = sum(pays.map((p) => p.processingFeeUsd));
  const apiExpenses = sum([...api.map((u) => u.costUsd), ...exp.filter((e) => e.category === "api").map((e) => e.amountUsd)]);
  const byCat = (c: Expense["category"]) => sum(exp.filter((e) => e.category === c).map((e) => e.amountUsd));
  const hosting = byCat("hosting");
  const software = byCat("software");
  const humanLabor = byCat("human_labor");
  const connects = byCat("marketplace_connects");
  const other = byCat("other");
  const netOperatingProfit = sum([gross, -refundTotal, -marketplaceFees, -processingFees, -apiExpenses, -hosting, -software, -humanLabor, -connects, -other]);

  return { gross, refunds: refundTotal, marketplaceFees, processingFees, apiExpenses, hosting, software, humanLabor, connects, other, netOperatingProfit, paymentCount: pays.length };
}

export function revenueClasses(f: FinanceInput) {
  const collectedByProject = new Map<string, number>();
  for (const p of f.payments.filter(isCollected)) if (p.projectId) collectedByProject.set(p.projectId, (collectedByProject.get(p.projectId) ?? 0) + p.grossUsd);
  const estimated = sum(f.opportunities.filter((o) => o.status !== "dismissed" && o.status !== "converted" && o.complianceStatus !== "blocked").map((o) => o.budgetUsd));
  const activeContracts = f.contracts.filter((c) => c.status === "active" || c.status === "completed");
  const contracted = sum(activeContracts.map((c) => c.valueUsd));
  const pendingPayment = sum(
    f.projects.filter((p) => p.stage === "delivered").map((p) => Math.max(0, p.priceUsd - (collectedByProject.get(p.id) ?? 0))),
  ) + sum(f.invoices.filter((i) => i.status === "issued").map((i) => i.amountUsd));
  const collected = sum(f.payments.filter(isCollected).map((p) => p.grossUsd));
  const refunds = sum(f.refunds.map((r) => r.amountUsd));
  const payoutsConfirmed = sum(f.payments.filter((p) => isCollected(p) && p.payoutConfirmed).map((p) => p.grossUsd - p.marketplaceFeeUsd - p.processingFeeUsd));
  const spent = sum([...f.expenses.map((e) => e.amountUsd), ...f.apiUsage.filter((u) => !u.simulated).map((u) => u.costUsd)]);
  return {
    estimated,
    contracted,
    pendingPayment: Math.round(pendingPayment * 100) / 100,
    collected,
    netCollected: sum([collected, -refunds]),
    availableCash: sum([payoutsConfirmed, -refunds, -spent]),
    outstandingInvoices: sum(f.invoices.filter((i) => i.status === "issued").map((i) => i.amountUsd)),
    confirmedPayouts: payoutsConfirmed,
  };
}

export type Period = "day" | "week" | "month" | "year";
export function periodStart(period: Period, now = new Date()): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (period === "week") d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // Monday
  if (period === "month") d.setUTCDate(1);
  if (period === "year") { d.setUTCMonth(0); d.setUTCDate(1); }
  return d;
}

/** Daily series of collected revenue and net profit for charts. */
export function dailySeries(f: FinanceInput, days: number, now = new Date()) {
  const out: { date: string; collected: number; net: number; api: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const to = new Date(from.getTime() + 86_400_000);
    const s = financeSummary(f, from, to);
    out.push({ date: from.toISOString().slice(0, 10), collected: s.gross, net: s.netOperatingProfit, api: s.apiExpenses });
  }
  return out;
}

/**
 * Allocate a project's net revenue across contributing agents by approved-task weight.
 * Works in cents with largest-remainder rounding so the allocations sum EXACTLY to the project's revenue
 * (no double counting of company revenue).
 */
export function attributeRevenue(netRevenueUsd: number, tasks: Pick<Task, "agentId" | "weight" | "status">[]): Record<string, number> {
  const approved = tasks.filter((t) => t.status === "approved" && t.agentId);
  const weights = new Map<string, number>();
  for (const t of approved) weights.set(t.agentId!, (weights.get(t.agentId!) ?? 0) + Math.max(0, t.weight));
  const total = [...weights.values()].reduce((a, b) => a + b, 0);
  if (!total) return {};
  const cents = Math.round(netRevenueUsd * 100);
  const entries = [...weights.entries()].map(([id, w]) => {
    const exact = (cents * w) / total;
    return { id, floor: Math.floor(exact), rem: exact - Math.floor(exact) };
  });
  let left = cents - entries.reduce((a, e) => a + e.floor, 0);
  entries.sort((a, b) => b.rem - a.rem || a.id.localeCompare(b.id));
  for (const e of entries) if (left > 0) { e.floor++; left--; }
  return Object.fromEntries(entries.map((e) => [e.id, e.floor / 100]));
}

export interface SimulatorInput { activeAgents: number; projectsPerAgentPerMonth: number; avgProjectPriceUsd: number; conversionRate: number; proposalsPerMonth: number; monthlyOpexUsd: number; marketplaceFeePct: number; apiCostPerProjectUsd: number; humanReviewCapacityPerMonth: number }

/** FORECAST ONLY. Projects capped by the tightest constraint: agent capacity, demand (proposals × conversion) or human review capacity. */
export function simulateRevenue(i: SimulatorInput) {
  const agentCapacity = i.activeAgents * i.projectsPerAgentPerMonth;
  const demand = i.proposalsPerMonth * i.conversionRate;
  const projects = Math.floor(Math.max(0, Math.min(agentCapacity, demand, i.humanReviewCapacityPerMonth)));
  const bottleneck = projects === Math.floor(i.humanReviewCapacityPerMonth) && i.humanReviewCapacityPerMonth <= Math.min(agentCapacity, demand) ? "human review capacity" : demand <= agentCapacity ? "demand (proposals × conversion)" : "agent capacity";
  const gross = projects * i.avgProjectPriceUsd;
  const fees = gross * i.marketplaceFeePct;
  const api = projects * i.apiCostPerProjectUsd;
  const net = gross - fees - api - i.monthlyOpexUsd;
  return { label: "FORECAST — not actual revenue", projects, bottleneck, gross: round(gross), fees: round(fees), api: round(api), opex: i.monthlyOpexUsd, net: round(net), perDay: round(gross / 30) };
}
const round = (x: number) => Math.round(x * 100) / 100;

export const REVENUE_TARGETS = [100, 300, 500, 1000, 3000, 10_000] as const;
