import { CsvButton, ExpenseForm, ParamSelect, PaymentForm, RefundForm } from "@/components/pw/c-forms";
import { RevenueSimulator } from "@/components/pw/c-simulator";
import { HBars, RevenueChart } from "@/components/pw/charts";
import { EstimateTag, Kpi, PageTitle, Panel, Tag, cx, td, th, usd } from "@/components/pw/ui";
import { dailySeries, financeSummary, isCollected, periodStart, revenueClasses, type Period } from "@/lib/pw/finance";
import { currentStore } from "@/lib/pw/ops";
import { attribution, financeInput, loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

type Row = { period: string; from: Date; to: Date };
function ranges(kind: "daily" | "weekly" | "monthly" | "annual", now = new Date()): Row[] {
  const out: Row[] = [];
  if (kind === "daily") for (let i = 0; i < 14; i++) { const f = new Date(periodStart("day", now).getTime() - i * 86_400_000); out.push({ period: f.toISOString().slice(0, 10), from: f, to: new Date(f.getTime() + 86_400_000) }); }
  if (kind === "weekly") for (let i = 0; i < 8; i++) { const f = new Date(periodStart("week", now).getTime() - i * 7 * 86_400_000); out.push({ period: `Week of ${f.toISOString().slice(0, 10)}`, from: f, to: new Date(f.getTime() + 7 * 86_400_000) }); }
  if (kind === "monthly") for (let i = 0; i < 12; i++) { const f = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); out.push({ period: f.toISOString().slice(0, 7), from: f, to: new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + 1, 1)) }); }
  if (kind === "annual") for (let i = 0; i < 3; i++) { const y = now.getUTCFullYear() - i; out.push({ period: String(y), from: new Date(Date.UTC(y, 0, 1)), to: new Date(Date.UTC(y + 1, 0, 1)) }); }
  return out;
}

export default async function RevenuePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const report = (["daily", "weekly", "monthly", "annual"].includes(sp.report ?? "") ? sp.report : "daily") as "daily" | "weekly" | "monthly" | "annual";
  const days = sp.days === "90" ? 90 : 30;
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const f = financeInput(w);
  const periods: [string, Period | null][] = [["Today", "day"], ["This week", "week"], ["This month", "month"], ["This year", "year"], ["Lifetime", null]];
  const sums = periods.map(([l, p]) => ({ label: l, s: financeSummary(f, p ? periodStart(p) : undefined) }));
  const c = revenueClasses(f);
  const series = dailySeries(f, days);
  const collected = w.payments.filter(isCollected);
  const byMkt = ["fiverr", "upwork", "pixelspun", "direct"].map((m) => ({ label: m === "pixelspun" ? "PixelSpun.com" : m[0].toUpperCase() + m.slice(1), value: Math.round(collected.filter((p) => p.marketplace === m).reduce((a, p) => a + p.grossUsd, 0) * 100) / 100 })).filter((x) => x.value > 0);
  const life = sums[4].s;
  const expenses = [["API", life.apiExpenses], ["Hosting", life.hosting], ["Software", life.software], ["Human labor", life.humanLabor], ["Upwork Connects", life.connects], ["Other", life.other]].map(([label, value]) => ({ label: String(label), value: Number(value) })).filter((x) => x.value > 0);
  const attr = [...attribution(w).entries()].map(([id, v]) => ({ label: `${id.slice(5)} ${w.agents.find((a) => a.id === id)?.name ?? ""}`, value: v })).sort((a, b) => b.value - a.value);
  const attrTotal = Math.round(attr.reduce((a, x) => a + x.value, 0) * 100) / 100;
  const rows = ranges(report).map((r) => ({ ...r, s: financeSummary(f, r.from, r.to) }));
  const csv: (string | number)[][] = [["Period", "Gross collected", "Refunds", "Marketplace fees", "Processing fees", "API", "Hosting", "Software", "Human labor", "Other", "Net operating profit"], ...rows.map((r) => [r.period, r.s.gross, r.s.refunds, r.s.marketplaceFees, r.s.processingFees, r.s.apiExpenses, r.s.hosting, r.s.software, r.s.humanLabor, r.s.connects + r.s.other, r.s.netOperatingProfit])];
  const enabled = w.agents.filter((a) => a.enabled).length;
  const avgPrice = collected.length ? collected.reduce((a, p) => a + p.grossUsd, 0) / collected.length : 300;

  const line = (label: string, v: number, neg = false) => (
    <div className="flex justify-between gap-2 py-0.5"><span className="min-w-0 text-pw-muted">{label}</span><span className={cx("shrink-0 whitespace-nowrap tabular-nums", neg && v > 0 && "text-pw-red")}>{neg && v > 0 ? "−" : ""}{usd(v)}</span></div>
  );

  return (
    <div className="space-y-4">
      <PageTitle kicker="Revenue Intelligence" title="Financial accountability" sub="Collected revenue = confirmed payments with a transaction reference. Estimated, contracted and pending amounts are tracked separately and never counted as revenue. Simulated demo API usage is excluded from expenses." />

      <Panel title="Revenue classes — kept separate">
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-8">
          <Kpi label="Estimated pipeline" value={usd(c.estimated, true)} sub={<EstimateTag />} />
          <Kpi label="Contracted" value={usd(c.contracted, true)} tone="cyan" sub="Signed, not revenue" />
          <Kpi label="Pending payment" value={usd(c.pendingPayment)} tone="amber" sub="Delivered/invoiced" />
          <Kpi label="Outstanding invoices" value={usd(c.outstandingInvoices)} />
          <Kpi label="Collected" value={usd(c.collected)} tone="emerald" sub="Verified" />
          <Kpi label="Net collected" value={usd(c.netCollected)} tone="emerald" sub="After refunds" />
          <Kpi label="Confirmed payouts" value={usd(c.confirmedPayouts)} tone="emerald" sub="Received net of fees" />
          <Kpi label="Available cash" value={usd(c.availableCash)} tone={c.availableCash >= 0 ? "emerald" : "red"} sub="Payouts − refunds − spend" />
        </div>
      </Panel>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        {sums.map(({ label, s }) => (
          <Panel key={label} title={label}>
            <div className="font-display text-[22px] font-semibold tabular-nums text-pw-emerald">{usd(s.gross)}</div>
            <div className="mb-2 text-[11px] text-pw-muted">gross collected · {s.paymentCount} payments</div>
            <div className="text-[12px]">
              {line("Refunds", s.refunds, true)}{line("Marketplace commissions", s.marketplaceFees, true)}{line("Payment processing", s.processingFees, true)}{line("API", s.apiExpenses, true)}{line("Hosting", s.hosting, true)}{line("Software", s.software, true)}{line("Human labor", s.humanLabor, true)}{line("Connects & other", s.connects + s.other, true)}
              <div className="mt-1 flex justify-between border-t border-pw-line pt-1 font-semibold"><span>Net operating profit</span><span className={cx("tabular-nums", s.netOperatingProfit >= 0 ? "text-pw-emerald" : "text-pw-red")}>{usd(s.netOperatingProfit)}</span></div>
            </div>
          </Panel>
        ))}
      </div>

      <Panel title={`Collected vs net — last ${days} days`} action={<ParamSelect name="days" label="" value={String(days)} options={[["30", "30 days"], ["90", "90 days"]]} />}>
        <RevenueChart data={series} series={[{ key: "collected", label: "Collected", color: "#10b981" }, { key: "net", label: "Net operating profit", color: "#8b5cf6" }]} height={240} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Collected by channel">{byMkt.length ? <HBars data={byMkt} color="#10b981" /> : <div className="text-[12.5px] text-pw-muted">No collected revenue.</div>}</Panel>
        <Panel title="Expenses by category">{expenses.length ? <HBars data={expenses} /> : <div className="text-[12.5px] text-pw-muted">No expenses recorded.</div>}</Panel>
        <Panel title="Attribution by agent" action={<Tag tone="muted">Σ {usd(attrTotal)}</Tag>}>
          <p className="mb-2 text-[11.5px] text-pw-muted">Each reconciled project's net revenue is split by approved-task weight (cent-exact), so agent totals sum to project revenue — never double-counted.</p>
          {attr.length ? <HBars data={attr} color="#10b981" /> : <div className="text-[12.5px] text-pw-muted">No reconciled projects yet.</div>}
        </Panel>
      </div>

      <Panel title="Financial reports" action={<div className="flex items-center gap-2"><ParamSelect name="report" label="" value={report} options={[["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["annual", "Annual"]]} /><CsvButton rows={csv} filename={`pixelspun-${w.env}-${report}-report.csv`} /></div>} pad={false}>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
          <table className="w-full min-w-[820px] text-[12px]">
            <thead><tr className="border-b border-pw-line">{csv[0].map((h) => <th key={String(h)} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-pw-line">
              {rows.map((r) => (
                <tr key={r.period}>
                  <td className={td}>{r.period}</td>
                  {[r.s.gross, r.s.refunds, r.s.marketplaceFees, r.s.processingFees, r.s.apiExpenses, r.s.hosting, r.s.software, r.s.humanLabor, r.s.connects + r.s.other].map((v, i) => <td key={i} className={cx(td, "tabular-nums", i === 0 && v > 0 && "text-pw-emerald")}>{usd(v)}</td>)}
                  <td className={cx(td, "font-semibold tabular-nums", r.s.netOperatingProfit < 0 ? "text-pw-red" : "")}>{usd(r.s.netOperatingProfit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Manual reconciliation — payment" className="lg:col-span-1"><PaymentForm /></Panel>
        <Panel title="Refund"><RefundForm payments={collected.slice(-40).reverse().map((p) => ({ id: p.id, label: `${usd(p.grossUsd)} · ${p.marketplace} · ${p.reference}` }))} /></Panel>
        <Panel title="Expense"><ExpenseForm /></Panel>
      </div>

      <Panel title="Revenue simulator">
        <RevenueSimulator initial={{ activeAgents: enabled, projectsPerAgentPerMonth: 4, avgProjectPriceUsd: Math.round(avgPrice), conversionRate: 0.12, proposalsPerMonth: 80, monthlyOpexUsd: 150, marketplaceFeePct: 0.12, apiCostPerProjectUsd: 1.5, humanReviewCapacityPerMonth: Math.round(w.settings.humanReviewCapacityPerWeek * 4.3) }} />
      </Panel>
    </div>
  );
}
