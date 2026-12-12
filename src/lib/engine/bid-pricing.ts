/**
 * Bid pricing, working capital and acquisition readiness.
 *
 * Money is computed in whole micro-dollars (1e-6 USD) with integer arithmetic, so totals never
 * drift from floating-point rounding. Government unit prices are rounded half-up to the number of
 * decimals each line is quoted in (cents for packages, 4 places for per-slice prices), and extended
 * amounts are unit price x quantity, rounded to the cent.
 *
 * Nothing here is a historical winning price. Supplier costs are inputs; when they are not from a
 * written supplier quote the result is marked low confidence.
 */

export const MICRO = 1_000_000;
export const toMicro = (usd: number) => Math.round(usd * MICRO);
export const fromMicro = (m: number) => m / MICRO;
/** Round micro-dollars half-up to `decimals` decimal places of a dollar. */
export function roundMicro(m: number, decimals: number): number {
  const step = 10 ** (6 - decimals);
  return Math.sign(m) * Math.floor((Math.abs(m) + step / 2) / step) * step;
}
/** Multiply micro-dollars by a percentage given as a number (e.g. 12.5), rounded to the micro. */
const pct = (m: number, p: number) => Math.round((m * Math.round(p * 1000)) / 100_000);

export interface PricingLine {
  clin: string;
  qty: number;
  /** Supplier cost per government unit (per pack, or per slice). */
  supplierUnitCost: number;
  /** Decimals the government price is quoted in. */
  priceDecimals: number;
  /** true when the cost comes from a written supplier quote stored in Contract Atlas. */
  costVerified: boolean;
}

export interface PricingInputs {
  lines: PricingLine[];
  weeks: number;
  freightPerWeek: number;
  insurance: number;
  admin: number;
  /** Annual interest rate on borrowed working capital, percent. */
  financingRatePct: number;
  contingencyPct: number;
  /** Target margin on price, percent (price = cost / (1 - margin)). */
  marginPct: number;
  /** Days after each delivery that the supplier must be paid (0 = on delivery). */
  supplierTermsDays: number;
  /** Days from delivery until the government pays (invoice lag + payment term). */
  govPayDays: number;
  /** Up-front deposit to suppliers. */
  deposit: number;
  /** Verified cash available, and committed financing (0 unless a lender has committed in writing). */
  cashAvailable: number;
  committedFinancing: number;
}

export interface LineResult { clin: string; unitPrice: number; extended: number; directCost: number; breakEvenUnit: number }
export interface PricingResult {
  lines: LineResult[];
  revenue: number; supplierCost: number; freight: number; insurance: number; admin: number;
  financing: number; contingency: number; totalCost: number;
  grossProfit: number; netProfit: number; marginPct: number; breakEvenTotal: number;
  weeklyPurchase: number; maxDeficit: number; requiredCapital: number; fundable: boolean; fundingGap: number;
  confidence: "verified" | "low";
}

/** All results are in dollars, exact to the cent (or 4 decimals for per-unit prices where quoted so). */
export function priceBid(inp: PricingInputs): PricingResult {
  const weeks = Math.max(1, Math.round(inp.weeks));
  const supplierCostM = inp.lines.reduce((s, l) => s + Math.round(toMicro(l.supplierUnitCost) * l.qty), 0);
  const freightM = roundMicro(toMicro(inp.freightPerWeek) * weeks, 2);
  const insuranceM = toMicro(inp.insurance), adminM = toMicro(inp.admin);
  const directM = supplierCostM + freightM;
  const contingencyM = roundMicro(pct(directM, inp.contingencyPct), 2);

  const wc = workingCapital(inp, supplierCostM, freightM, weeks);
  const borrowedM = Math.max(0, wc.maxDeficitM - toMicro(inp.cashAvailable));
  // Interest on the borrowed peak for the length of the contract plus the payment lag.
  const days = weeks * 7 + Math.max(0, inp.govPayDays - inp.supplierTermsDays);
  const financingM = roundMicro(Math.round((borrowedM * Math.round(inp.financingRatePct * 1000) * days) / (100_000 * 365)), 2);

  const overheadM = insuranceM + adminM + financingM + contingencyM;
  const totalCostM = directM + overheadM;
  const marginK = Math.round(inp.marginPct * 1000); // thousandths of a percent
  const priceFactorDen = 100_000 - marginK; // price = cost * 100000 / (100000 - margin)

  const lines: LineResult[] = inp.lines.map((l) => {
    const lineCostM = Math.round(toMicro(l.supplierUnitCost) * l.qty);
    // Spread freight and overhead over lines in proportion to supplier cost.
    const shareM = supplierCostM > 0 ? Math.round(((freightM + overheadM) * lineCostM) / supplierCostM) : 0;
    const fullM = lineCostM + shareM;
    const unitCostM = l.qty > 0 ? fullM / l.qty : 0;
    const unitPriceM = priceFactorDen > 0 ? roundMicro(Math.round((unitCostM * 100_000) / priceFactorDen), l.priceDecimals) : 0;
    const step = 10 ** (6 - l.priceDecimals);
    const breakEvenM = Math.ceil(Math.round(unitCostM) / step) * step; // lowest quotable price that covers cost
    return { clin: l.clin, unitPrice: fromMicro(unitPriceM), extended: fromMicro(roundMicro(unitPriceM * l.qty, 2)), directCost: fromMicro(roundMicro(lineCostM, 2)), breakEvenUnit: fromMicro(breakEvenM) };
  });
  const revenueM = lines.reduce((s, l) => s + toMicro(l.extended), 0);
  const grossM = revenueM - directM;
  const netM = revenueM - totalCostM;
  const requiredM = wc.maxDeficitM;
  const fundingGapM = Math.max(0, requiredM - toMicro(inp.cashAvailable) - toMicro(inp.committedFinancing));
  return {
    lines,
    revenue: fromMicro(revenueM), supplierCost: fromMicro(roundMicro(supplierCostM, 2)), freight: fromMicro(freightM),
    insurance: fromMicro(insuranceM), admin: fromMicro(adminM), financing: fromMicro(financingM), contingency: fromMicro(contingencyM),
    totalCost: fromMicro(roundMicro(totalCostM, 2)), grossProfit: fromMicro(roundMicro(grossM, 2)), netProfit: fromMicro(roundMicro(netM, 2)),
    marginPct: revenueM > 0 ? Math.round((netM / revenueM) * 10000) / 100 : 0,
    breakEvenTotal: fromMicro(roundMicro(totalCostM, 2)),
    weeklyPurchase: fromMicro(roundMicro(Math.round((supplierCostM + freightM) / weeks), 2)),
    maxDeficit: fromMicro(roundMicro(wc.maxDeficitM, 2)), requiredCapital: fromMicro(roundMicro(requiredM, 2)),
    fundable: fundingGapM === 0, fundingGap: fromMicro(roundMicro(fundingGapM, 2)),
    confidence: inp.lines.every((l) => l.costVerified) ? "verified" : "low",
  };
}

/** Day-by-day cash: pay the supplier `supplierTermsDays` after each weekly delivery, collect `govPayDays` after it. */
function workingCapital(inp: PricingInputs, supplierCostM: number, freightM: number, weeks: number) {
  const outPerWeek = Math.round((supplierCostM + freightM) / weeks);
  // Revenue per week is unknown until priced; deficit is driven by cost timing, so collect cost-equivalent.
  const events = new Map<number, number>();
  const add = (day: number, m: number) => events.set(day, (events.get(day) ?? 0) + m);
  add(0, -toMicro(inp.deposit));
  for (let w = 0; w < weeks; w++) {
    const day = w * 7;
    add(day + Math.max(0, inp.supplierTermsDays), -outPerWeek);
    add(day + Math.max(0, inp.govPayDays), outPerWeek); // recovers cost; profit arrives on top
  }
  add(Math.max(0, inp.govPayDays), toMicro(inp.deposit)); // deposit credited against the first invoice
  let cum = 0, min = 0;
  for (const d of [...events.keys()].sort((a, b) => a - b)) { cum += events.get(d)!; min = Math.min(min, cum); }
  return { maxDeficitM: min < 0 ? -min : 0 };
}

export interface StressRow { name: string; netProfit: number; marginPct: number; maxDeficit: number; fundable: boolean }
/** Re-price with each shock applied, keeping the quoted unit prices fixed (a quote can't change after award). */
export function stressTest(inp: PricingInputs): StressRow[] {
  const base = priceBid(inp);
  const fixedRevenue = (i: PricingInputs) => {
    const r = priceBid(i);
    const revenue = base.lines.reduce((s, l, k) => s + Math.round(toMicro(l.unitPrice) * i.lines[k].qty), 0);
    const netM = revenue - toMicro(r.totalCost);
    return { name: "", netProfit: fromMicro(roundMicro(netM, 2)), marginPct: revenue > 0 ? Math.round((netM / revenue) * 10000) / 100 : 0, maxDeficit: r.maxDeficit, fundable: r.fundable };
  };
  const scen: [string, (i: PricingInputs) => PricingInputs][] = [
    ["Base case", (i) => i],
    ["Supplier costs +10%", (i) => ({ ...i, lines: i.lines.map((l) => ({ ...l, supplierUnitCost: l.supplierUnitCost * 1.1 })) })],
    ["Freight +25%", (i) => ({ ...i, freightPerWeek: i.freightPerWeek * 1.25 })],
    ["Government pays 30 days late", (i) => ({ ...i, govPayDays: i.govPayDays + 30 })],
    ["3% of shipments rejected and replaced", (i) => ({ ...i, admin: i.admin + 0.03 * i.lines.reduce((s, l) => s + l.supplierUnitCost * l.qty, 0) })],
    ["Emergency replacement week at +40%", (i) => ({ ...i, admin: i.admin + 0.4 * (i.lines.reduce((s, l) => s + l.supplierUnitCost * l.qty, 0) / Math.max(1, i.weeks)) })],
    ["Quantities cut 20%", (i) => ({ ...i, lines: i.lines.map((l) => ({ ...l, qty: Math.round(l.qty * 0.8) })) })],
  ];
  return scen.map(([name, f]) => ({ ...fixedRevenue(f(inp)), name }));
}

// ------------------------------------------------------------------ Acquisition readiness score
export type SupplierState = "none" | "discovered" | "qualified" | "quoted_partial" | "quoted_all";
export interface ReadinessInputs {
  supplier: SupplierState;
  pricing: PricingResult | null;
  complianceMaterialTotal: number;
  complianceMaterialResolved: number;
  hardFailure: boolean;
  delivery: "confirmed" | "likely" | "unknown" | "infeasible";
  hoursToDeadline: number;
  recurring: boolean;
}
export interface Readiness { total: number; parts: { key: string; label: string; points: number; max: number; why: string }[]; tier: string; blocked: boolean; note: string }

export function readiness(r: ReadinessInputs): Readiness {
  const sup = { none: 0, discovered: 5, qualified: 12, quoted_partial: 15, quoted_all: 20 }[r.supplier];
  const m = r.pricing?.marginPct ?? null;
  let margin = m === null ? 0 : m >= 15 ? 20 : m >= 10 ? 15 : m >= 5 ? 10 : m > 0 ? 5 : 0;
  if (r.pricing?.confidence === "low") margin = Math.floor(margin / 2);
  const cap = !r.pricing ? 0 : r.pricing.fundable ? 20 : 0;
  const comp = r.complianceMaterialTotal ? Math.floor((15 * r.complianceMaterialResolved) / r.complianceMaterialTotal) : 0;
  const del = { confirmed: 10, likely: 5, unknown: 0, infeasible: 0 }[r.delivery];
  const h = r.hoursToDeadline, dl = h >= 168 ? 10 : h >= 72 ? 6 : h >= 24 ? 3 : 0;
  const rec = r.recurring ? 5 : 0;
  const parts = [
    { key: "supplier", label: "Supplier availability", points: sup, max: 20, why: { none: "No supplier found", discovered: "Suppliers discovered, none qualified", qualified: "Qualified supplier, no written quote", quoted_partial: "Written quotes for some line items", quoted_all: "Written quotes cover every line item" }[r.supplier] },
    { key: "margin", label: "Projected operating margin", points: margin, max: 20, why: m === null ? "Not priced yet" : `${m}% projected${r.pricing?.confidence === "low" ? ", halved: costs not from written quotes" : ""}` },
    { key: "capital", label: "Working capital feasibility", points: cap, max: 20, why: !r.pricing ? "Not priced yet" : r.pricing.fundable ? "Peak cash need covered by verified cash and committed financing" : `Short by $${r.pricing.fundingGap.toLocaleString("en-US")}` },
    { key: "compliance", label: "Compliance readiness", points: comp, max: 15, why: `${r.complianceMaterialResolved} of ${r.complianceMaterialTotal} material requirements resolved` },
    { key: "delivery", label: "Delivery feasibility", points: del, max: 10, why: { confirmed: "Supplier confirmed the schedule in writing", likely: "Likely, not confirmed", unknown: "Unknown", infeasible: "Not feasible" }[r.delivery] },
    { key: "deadline", label: "Deadline feasibility", points: dl, max: 10, why: h <= 0 ? "Deadline passed" : `${Math.floor(h)} hours left` },
    { key: "recurring", label: "Recurring revenue potential", points: rec, max: 5, why: r.recurring ? "Bought every quarter" : "One-time" },
  ];
  const total = parts.reduce((s, p) => s + p.points, 0);
  const blocked = r.hardFailure || r.delivery === "infeasible" || h <= 0;
  const tier = blocked ? "Blocked" : total >= 90 ? "High acquisition readiness" : total >= 75 ? "Priority opportunity" : total >= 60 ? "Additional research required" : total >= 40 ? "Low readiness" : "Deprioritize";
  return { total, parts, tier, blocked, note: "Measures readiness to bid, not the chance of winning." };
}
