// Sales growth milestones. Targets, not promises: progress uses measured counts only.
export interface MilestoneInput {
  approvedDesigns: number;
  liveProducts: number;
  avgDailyOrders7d: number; // measured
  bestDayOrders: number;
  revenueToDate: number;
  sessions7d?: number; // measured visitor count where channels report it
  orders7d: number;
  ordersPerProductPerDay?: number; // measured
}
export interface Milestone {
  stage: number;
  title: string;
  target: number;
  unit: "designs" | "products" | "orders/day";
  current: number;
  pct: number;
  reached: boolean;
}
export const STAGES: { title: string; target: number; unit: Milestone["unit"] }[] = [
  { title: "First 100 approved designs", target: 100, unit: "designs" },
  { title: "First 100 live products", target: 100, unit: "products" },
  { title: "5 daily orders", target: 5, unit: "orders/day" },
  { title: "10 daily orders", target: 10, unit: "orders/day" },
  { title: "25 daily orders", target: 25, unit: "orders/day" },
  { title: "50 daily orders", target: 50, unit: "orders/day" },
  { title: "100 daily orders", target: 100, unit: "orders/day" },
  { title: "200 daily orders", target: 200, unit: "orders/day" },
];

export function milestones(i: MilestoneInput): Milestone[] {
  return STAGES.map((s, idx) => {
    const current = s.unit === "designs" ? i.approvedDesigns : s.unit === "products" ? i.liveProducts : i.avgDailyOrders7d;
    const pct = Math.min(100, (current / s.target) * 100);
    return { stage: idx + 1, ...s, current, pct, reached: current >= s.target };
  });
}

export interface GapAnalysis {
  measuredConversionRate: number | null; // null until sessions are reported
  conversionRateUsed: number;
  conversionIsAssumption: boolean;
  requiredDailyVisitors: number;
  currentDailyVisitors: number | null;
  trafficGap: number | null;
  ordersPerProductPerDay: number | null;
  productsRequired: number | null; // null until there is measured sell-through
}
export function gap(i: MilestoneInput, targetDaily: number, assumedConversion: number): GapAnalysis {
  const measured = i.sessions7d && i.sessions7d > 0 ? i.orders7d / i.sessions7d : null;
  const cr = measured ?? assumedConversion;
  const required = cr > 0 ? Math.ceil(targetDaily / cr) : Infinity;
  const visitors = i.sessions7d ? i.sessions7d / 7 : null;
  const opp = i.ordersPerProductPerDay ?? (i.liveProducts > 0 && i.orders7d > 0 ? i.orders7d / 7 / i.liveProducts : null);
  return {
    measuredConversionRate: measured,
    conversionRateUsed: cr,
    conversionIsAssumption: measured === null,
    requiredDailyVisitors: required,
    currentDailyVisitors: visitors,
    trafficGap: visitors === null ? null : Math.max(0, required - visitors),
    ordersPerProductPerDay: opp,
    productsRequired: opp && opp > 0 ? Math.ceil(targetDaily / opp) : null,
  };
}
