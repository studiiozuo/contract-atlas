"use client";
import { useEffect, useState } from "react";
import { Calculator, Wallet } from "lucide-react";
import { api, useAction, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Field, Input, Notice, PageHeader, Progress, Skeleton, Stat } from "@/components/ui";
import type { AppSettings, Expense, FinanceAssumptions } from "@/lib/types";
import type { FinanceResult } from "@/lib/engine/finance";
import { ago, usd } from "@/lib/format";

type Data = { assumptions: FinanceAssumptions; budgets: AppSettings["budgets"]; permissions: AppSettings["permissions"]; projection: FinanceResult; actual: { aiToday: number; aiMonth: number; byCategory: Record<string, number>; revenueMonth: number; ordersMonth: number }; expenses: Expense[] };

const FIELDS: { k: keyof FinanceAssumptions; label: string; step?: number; pct?: boolean }[] = [
  { k: "retailPrice", label: "Retail price ($)" },
  { k: "productionCost", label: "Production cost ($)" },
  { k: "shippingCost", label: "Shipping cost ($)" },
  { k: "feesPct", label: "Platform + payment fees (%)" },
  { k: "dailyOrderTarget", label: "Orders per day" },
  { k: "conversionRate", label: "Conversion rate (%)", pct: true, step: 0.1 },
  { k: "refundRatePct", label: "Refund rate (%)" },
  { k: "aiMonthlyCost", label: "AI tools / month ($)" },
  { k: "adsMonthly", label: "Paid ads / month ($)" },
  { k: "fixedMonthly", label: "Other fixed / month ($)" },
  { k: "fulfillmentDaysFloat", label: "Fulfillment float (days)" },
];

export default function FinancePage() {
  const q = useApi<Data>("/api/finance");
  const [a, setA] = useState<FinanceAssumptions | null>(null);
  const [p, setP] = useState<FinanceResult | null>(null);
  useEffect(() => { if (q.data && !a) { setA(q.data.assumptions); setP(q.data.projection); } }, [q.data, a]);
  useEffect(() => {
    if (!a) return;
    const t = setTimeout(() => api<{ projection: FinanceResult }>("/api/finance", { body: { assumptions: a } }).then((r) => setP(r.projection)).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [a]);
  const save = useAction(() => api("/api/finance", { body: { assumptions: a, save: true } }), { success: "Assumptions saved" });
  if (!q.data || !a || !p) return <Skeleton className="h-96" />;
  const d = q.data;
  const inf = (n: number, f: (n: number) => string) => (Number.isFinite(n) ? f(n) : "never");
  return (
    <>
      <PageHeader icon={Wallet} title="Financial Center" sub="Projections from your assumptions next to measured actuals. Nothing here is a forecast of guaranteed sales." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenue this month" value={usd(d.actual.revenueMonth)} sub={`${d.actual.ordersMonth} real orders`} />
        <Stat label="AI spend today" value={usd(d.actual.aiToday)} sub={`budget ${usd(d.budgets.aiDailyUsd, 0)}`} tone={d.actual.aiToday >= d.budgets.aiDailyUsd ? "red" : undefined} />
        <Stat label="AI spend this month" value={usd(d.actual.aiMonth)} sub={`budget ${usd(d.budgets.aiMonthlyUsd, 0)}`} />
        <Stat label="Paid ads budget" value={usd(d.budgets.adsMonthlyUsd, 0)} sub={d.permissions.allowPaidAds ? "allowed" : "locked off"} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-1">
          <CardHeader title={<span className="flex items-center gap-1.5"><Calculator className="h-4 w-4" />Assumptions</span>} sub="Edit to recalculate instantly" actions={<Button size="sm" variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined as never)}>Save</Button>} />
          <div className="grid grid-cols-2 gap-3 p-4">
            {FIELDS.map((f) => (
              <Field key={f.k} label={f.label}>
                <Input type="number" step={f.step ?? 1} min={0} value={f.pct ? +(a[f.k] * 100).toFixed(2) : a[f.k]} onChange={(e) => setA({ ...a, [f.k]: f.pct ? Number(e.target.value) / 100 : Number(e.target.value) })} />
              </Field>
            ))}
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Projection" sub={<>At {a.dailyOrderTarget} orders/day — <Badge tone="amber">assumption-based</Badge></>} />
          <div className="grid gap-px bg-line sm:grid-cols-3">
            {[
              ["Contribution / order", usd(p.contributionPerOrder), `${p.marginPct.toFixed(1)}% margin`],
              ["Daily revenue", usd(p.dailyRevenue, 0), `${usd(p.dailyContribution, 0)} contribution`],
              ["Monthly revenue", usd(p.monthlyRevenue, 0), `${usd(p.annualRevenue, 0)} / year`],
              ["Monthly contribution", usd(p.monthlyContribution, 0), `after ${usd(p.refundAllowanceMonthly, 0)} refunds`],
              ["Operating costs / month", usd(p.monthlyOperatingCosts, 0), "AI + ads + fixed"],
              ["Operating profit / month", usd(p.operatingProfitMonthly, 0), p.operatingProfitMonthly >= 0 ? "positive" : "loss"],
              ["Visitors needed / day", inf(p.requiredDailyVisitors, (n) => n.toLocaleString()), `at ${(a.conversionRate * 100).toFixed(1)}% conversion`],
              ["Break-even", inf(p.breakEvenOrdersPerDay, (n) => `${n} orders/day`), inf(p.breakEvenOrdersPerMonth, (n) => `${n} / month`)],
              ["Fulfillment working capital", usd(p.fulfillmentWorkingCapital, 0), `${a.fulfillmentDaysFloat} days of production + shipping`],
            ].map(([l, v, s]) => (
              <div key={l} className="bg-surface p-4"><div className="text-xs text-muted">{l}</div><div className="mt-1 text-lg font-semibold tabular-nums">{v}</div><div className="text-[11px] text-muted">{s}</div></div>
            ))}
          </div>
          {p.contributionPerOrder <= 0 && <Notice tone="red" className="m-4">Each order loses money at these numbers. Raise price or reduce costs before scaling.</Notice>}
        </Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Budgets" sub="Agents pause nonessential work when a budget is exhausted. Change in Settings." />
          <div className="space-y-3 p-4 text-sm">
            <div><div className="mb-1 flex justify-between"><span>AI today</span><span className="tabular-nums text-muted">{usd(d.actual.aiToday)} / {usd(d.budgets.aiDailyUsd, 0)}</span></div><Progress value={(d.actual.aiToday / Math.max(0.01, d.budgets.aiDailyUsd)) * 100} tone={d.actual.aiToday >= d.budgets.aiDailyUsd ? "red" : "blue"} /></div>
            <div><div className="mb-1 flex justify-between"><span>AI this month</span><span className="tabular-nums text-muted">{usd(d.actual.aiMonth)} / {usd(d.budgets.aiMonthlyUsd, 0)}</span></div><Progress value={(d.actual.aiMonth / Math.max(0.01, d.budgets.aiMonthlyUsd)) * 100} /></div>
            <div className="flex justify-between"><span>Designs per day cap</span><span className="tabular-nums">{d.budgets.designsPerDay}</span></div>
            <div className="flex justify-between"><span>Listing fees / month</span><span className="tabular-nums">{usd(d.budgets.listingFeesMonthlyUsd, 0)} {d.permissions.allowListingFees ? "" : <Badge>not authorised</Badge>}</span></div>
            <div className="flex justify-between"><span>Fulfillment reserve</span><span className="tabular-nums">{usd(d.budgets.fulfillmentReserveUsd, 0)}</span></div>
            {Object.keys(d.actual.byCategory).length > 0 && <div className="border-t border-line pt-2 text-xs text-muted">This month by category: {Object.entries(d.actual.byCategory).map(([k, v]) => `${k} ${usd(v)}`).join(" · ")}</div>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Expense ledger" sub="Recorded by agents for each paid call (estimated unless verified)." />
          <ul className="max-h-80 divide-y divide-line overflow-y-auto text-sm">
            {d.expenses.map((e) => (
              <li key={e.id} className="flex items-center gap-2 px-4 py-2"><Badge>{e.category}</Badge><span className="min-w-0 flex-1 truncate">{e.note}</span>{!e.verified && <span className="text-[10px] text-muted">est.</span>}<span className="tabular-nums">{usd(e.amountUsd, 4)}</span><span className="w-16 text-right text-[11px] text-muted">{ago(e.at)}</span></li>
            ))}
            {!d.expenses.length && <li className="p-4 text-muted">No expenses recorded.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
