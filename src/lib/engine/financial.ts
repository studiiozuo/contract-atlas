// Financial intelligence engine. Pure functions: safe to run on the server or in the browser
// (the scenario sliders recalculate client-side instantly).
import type { FinancialInputs, MoneyValue } from "../types";

export interface ScenarioAdjustments {
  supplierPricePct?: number; // +0.1 = supplier prices 10% higher
  bidPricePct?: number;
  paymentDelayDays?: number; // extra days buyer takes to pay
  shippingPct?: number;
  laborPct?: number;
  financingRateAnnual?: number;
  awardProbability?: number;
}

export interface CashFlowMonth {
  month: number;
  inflow: number;
  outflow: number;
  net: number;
  cumulative: number;
  events: string[];
}

export interface FinancialModel {
  revenue: number;
  revenueBasis: string;
  materialCost: number;
  laborCost: number;
  transportCost: number;
  grossProfit: number;
  grossMargin: number;
  insuranceCost: number;
  bondingCost: number;
  complianceCost: number;
  adminCost: number;
  contingency: number;
  financingCost: number;
  contributionProfit: number;
  contributionMargin: number;
  peakWorkingCapital: number;
  maxCashExposureMonth: number;
  breakEvenMonth: number | null;
  cashConversionCycleDays: number;
  awardProbability: number;
  pursuitCost: number;
  expectedValue: number;
  /** contribution profit / peak working capital. Infinity-safe: null when no capital is required. */
  capitalEfficiency: number | null;
  cashFlow: CashFlowMonth[];
  flags: string[];
  /** false when no direct cost (material, labor, transport) is known: profit figures are then not meaningful */
  costsKnown: boolean;
}

const DAY = 30.4;

export function defaultFinancialInputs(partial: Partial<FinancialInputs> = {}): FinancialInputs {
  return {
    supplierQuoteVerified: false,
    laborCost: 0,
    transportCost: 0,
    insuranceCost: 0,
    bondingCost: 0,
    complianceCost: 0,
    adminCost: 0,
    contingencyPct: 0.05,
    financingRateAnnual: 0.12,
    pursuitCost: 1500,
    awardProbability: 0.15,
    durationMonths: 3,
    supplierLeadTimeDays: 21,
    supplierDepositPct: 0.3,
    supplierPaymentTermsDays: 30,
    buyerPaymentTermsDays: 30,
    invoiceLagDays: 5,
    ...partial,
  };
}

export function applyScenario(inp: FinancialInputs, adj: ScenarioAdjustments = {}): FinancialInputs {
  const f = (v: number | undefined, pct?: number) => (v === undefined ? undefined : v * (1 + (pct ?? 0)));
  return {
    ...inp,
    unitCost: f(inp.unitCost, adj.supplierPricePct),
    unitPrice: f(inp.unitPrice, adj.bidPricePct),
    revenueOverride: f(inp.revenueOverride, adj.bidPricePct),
    transportCost: inp.transportCost * (1 + (adj.shippingPct ?? 0)),
    laborCost: inp.laborCost * (1 + (adj.laborPct ?? 0)),
    buyerPaymentTermsDays: inp.buyerPaymentTermsDays + (adj.paymentDelayDays ?? 0),
    financingRateAnnual: adj.financingRateAnnual ?? inp.financingRateAnnual,
    awardProbability: adj.awardProbability ?? inp.awardProbability,
  };
}

function revenueOf(inp: FinancialInputs, published?: MoneyValue): { revenue: number; basis: string } {
  if (inp.units && inp.unitPrice) return { revenue: inp.units * inp.unitPrice, basis: `${inp.units} units × bid price` };
  if (inp.revenueOverride) return { revenue: inp.revenueOverride, basis: "analyst revenue estimate" };
  if (published && published.amount > 0) {
    // A ceiling is not attainable revenue. Haircut ceilings and unknown bases conservatively.
    const factor = published.basis === "ceiling" ? 0.35 : published.basis === "unknown" ? 0.5 : 1;
    return { revenue: published.amount * factor, basis: `${Math.round(factor * 100)}% of published ${published.basis} value` };
  }
  return { revenue: 0, basis: "no revenue basis" };
}

/**
 * Build the full financial model. Cash flow is simulated monthly:
 * - deliveries are spread evenly across the performance period (months 1..duration)
 * - supplier deposit is paid when each tranche is ordered (delivery month - lead time), balance after supplier terms
 * - labor + transport are paid in the delivery month; insurance/bonding/compliance up front; admin spread evenly
 * - each tranche is invoiced at delivery + invoice lag and collected after buyer payment terms
 */
export function buildFinancialModel(input: FinancialInputs, published?: MoneyValue, adj?: ScenarioAdjustments): FinancialModel {
  const inp = adj ? applyScenario(input, adj) : input;
  const flags: string[] = [];
  const { revenue, basis } = revenueOf(inp, published);
  if (revenue === 0) flags.push("No revenue basis: add units and bid price, or a revenue estimate.");

  let materialCost = 0;
  if (inp.units && inp.unitCost !== undefined) materialCost = inp.units * inp.unitCost;
  else if (inp.unitCost !== undefined && inp.revenueOverride) materialCost = inp.unitCost;
  if (!inp.supplierQuoteVerified && materialCost > 0)
    flags.push("Material cost is an estimate: no verified supplier quotation on file.");
  if (materialCost === 0 && inp.laborCost === 0 && revenue > 0)
    flags.push("No direct costs entered: profit is unknown until costs are added.");
  const costsKnown = materialCost + inp.laborCost + inp.transportCost > 0;

  const labor = inp.laborCost;
  const transport = inp.transportCost;
  const grossProfit = revenue - materialCost - labor - transport;
  const direct = materialCost + labor + transport;
  const contingency = direct * inp.contingencyPct;
  const fixed = inp.insuranceCost + inp.bondingCost + inp.complianceCost + inp.adminCost;

  const months = Math.max(1, Math.round(inp.durationMonths));
  const leadMonths = Math.ceil(inp.supplierLeadTimeDays / DAY);
  const collectLag = Math.ceil((inp.invoiceLagDays + inp.buyerPaymentTermsDays) / DAY);
  const supplierLag = Math.ceil(inp.supplierPaymentTermsDays / DAY);
  // Month index 0 = award/kickoff. Allow ordering before month 0 to be pulled into month 0.
  const horizon = months + Math.max(collectLag, supplierLag) + 2;
  const flows: CashFlowMonth[] = Array.from({ length: horizon + 1 }, (_, m) => ({ month: m, inflow: 0, outflow: 0, net: 0, cumulative: 0, events: [] }));
  const add = (m: number, out: number, inn: number, ev?: string) => {
    const i = Math.min(Math.max(0, m), horizon);
    flows[i].outflow += out;
    flows[i].inflow += inn;
    if (ev) flows[i].events.push(ev);
  };

  add(0, inp.insuranceCost + inp.bondingCost + inp.complianceCost, 0, "Insurance, bonding & compliance");
  for (let t = 1; t <= months; t++) {
    const share = 1 / months;
    const mat = materialCost * share;
    const deliveryMonth = leadMonths > 0 ? Math.max(t, leadMonths) : t;
    const orderMonth = deliveryMonth - leadMonths;
    add(orderMonth, mat * inp.supplierDepositPct, 0, mat > 0 ? `Supplier deposit (tranche ${t})` : undefined);
    add(deliveryMonth + supplierLag, mat * (1 - inp.supplierDepositPct), 0, mat > 0 ? `Supplier balance (tranche ${t})` : undefined);
    add(deliveryMonth, (labor + transport + contingency) * share + inp.adminCost * share, 0, `Delivery ${t}`);
    add(deliveryMonth + collectLag, 0, revenue * share, `Payment received (invoice ${t})`);
  }

  // First pass without financing to find exposure, then charge financing on average exposure.
  const runCum = () => {
    let cum = 0;
    let peak = 0;
    let peakMonth = 0;
    let breakEven: number | null = null;
    let exposureMonths = 0;
    for (const f of flows) {
      f.net = f.inflow - f.outflow;
      cum += f.net;
      f.cumulative = cum;
      if (-cum > peak) {
        peak = -cum;
        peakMonth = f.month;
      }
      if (cum < 0) exposureMonths += -cum;
    }
    // break-even: first month after which cumulative stays >= 0
    for (let i = flows.length - 1; i >= 0; i--) {
      if (flows[i].cumulative < 0) {
        breakEven = i + 1 < flows.length ? flows[i + 1].month : null;
        break;
      }
      if (i === 0) breakEven = 0;
    }
    return { peak, peakMonth, breakEven, exposureMonths };
  };
  const first = runCum();
  const financingCost = (first.exposureMonths * inp.financingRateAnnual) / 12;
  if (financingCost > 0) {
    const lastCollect = Math.min(months + leadMonths + collectLag, horizon);
    add(lastCollect, financingCost, 0, "Financing cost");
  }
  const final = runCum();

  const contributionProfit = grossProfit - fixed - contingency - financingCost;
  const ccc = Math.round(inp.invoiceLagDays + inp.buyerPaymentTermsDays + inp.supplierLeadTimeDays * inp.supplierDepositPct - inp.supplierPaymentTermsDays * (1 - inp.supplierDepositPct));
  if (inp.buyerPaymentTermsDays > 45) flags.push(`Buyer payment terms of ${inp.buyerPaymentTermsDays} days stretch working capital.`);
  if (!inp.awardProbabilityBasis) flags.push("Award probability is an unsupported assumption: document the basis.");

  const ev = contributionProfit * inp.awardProbability - inp.pursuitCost;
  return {
    revenue,
    revenueBasis: basis,
    materialCost,
    laborCost: labor,
    transportCost: transport,
    grossProfit,
    grossMargin: revenue > 0 ? grossProfit / revenue : 0,
    insuranceCost: inp.insuranceCost,
    bondingCost: inp.bondingCost,
    complianceCost: inp.complianceCost,
    adminCost: inp.adminCost,
    contingency,
    financingCost,
    contributionProfit,
    contributionMargin: revenue > 0 ? contributionProfit / revenue : 0,
    peakWorkingCapital: final.peak,
    maxCashExposureMonth: final.peakMonth,
    breakEvenMonth: final.breakEven,
    cashConversionCycleDays: ccc,
    awardProbability: inp.awardProbability,
    pursuitCost: inp.pursuitCost,
    expectedValue: ev,
    capitalEfficiency: final.peak > 0 ? contributionProfit / final.peak : null,
    cashFlow: flows,
    flags,
    costsKnown,
  };
}

export const SCENARIOS: Record<"conservative" | "base" | "optimistic", ScenarioAdjustments> = {
  conservative: { supplierPricePct: 0.1, bidPricePct: -0.05, paymentDelayDays: 30, shippingPct: 0.2, laborPct: 0.1 },
  base: {},
  optimistic: { supplierPricePct: -0.05, bidPricePct: 0.03, paymentDelayDays: 0, shippingPct: -0.1, laborPct: -0.05 },
};

export function buildScenarios(inp: FinancialInputs, published?: MoneyValue) {
  return {
    conservative: buildFinancialModel(inp, published, {
      ...SCENARIOS.conservative,
      awardProbability: Math.max(0, inp.awardProbability * 0.6),
    }),
    base: buildFinancialModel(inp, published),
    optimistic: buildFinancialModel(inp, published, {
      ...SCENARIOS.optimistic,
      awardProbability: Math.min(1, inp.awardProbability * 1.4),
    }),
  };
}
