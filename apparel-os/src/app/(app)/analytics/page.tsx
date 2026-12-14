"use client";
import { BarChart3, Check, Trophy } from "lucide-react";
import { toast } from "sonner";
import { api, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Empty, Notice, PageHeader, Progress, Skeleton, Stat } from "@/components/ui";
import { Bars, TimeArea } from "@/components/charts";
import type { SalesMetric } from "@/lib/types";
import type { GapAnalysis, Milestone } from "@/lib/engine/milestones";
import { usd } from "@/lib/format";

type Row = { key: string; name?: string; units: number; revenue: number };
type Data = {
  summary: { orders: number; revenue: number; aov: number; refunds: number; refundRate: number; contributionTotal: number; byDesign: Row[]; byCollection: Row[]; byColor: Row[]; byChannel: Row[] };
  metrics: SalesMetric[];
  milestones: Milestone[];
  gap: GapAnalysis;
};

function Breakdown({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <Card>
      <CardHeader title={title} />
      {rows.length === 0 ? <div className="p-4 text-sm text-muted">No sales yet.</div> : (
        <div className="p-2"><Bars data={rows.slice(0, 8).map((r) => ({ name: r.name ?? r.key, units: r.units }))} x="name" series={[{ key: "units", name: "Units" }]} layout="vertical" height={Math.max(120, Math.min(8, rows.length) * 34)} /></div>
      )}
    </Card>
  );
}

export default function AnalyticsPage() {
  const q = useApi<Data>("/api/analytics", { refetchInterval: 30_000 });
  if (!q.data) return <Skeleton className="h-96" />;
  const { summary: s, gap: g } = q.data;
  const series = q.data.metrics.slice(-60).map((m) => ({ date: m.date.slice(5), orders: m.orders, revenue: m.revenue }));
  return (
    <>
      <PageHeader icon={BarChart3} title="Sales Analytics" sub="Measured from synced, non-demo orders only. Projections are labelled as assumptions." actions={<Button variant="outline" onClick={async () => { await api("/api/agents", { body: { action: "run", id: "sales_intel" } }); toast.success("Sales Intelligence agent queued"); }}>Run analysis</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Orders" value={s.orders} />
        <Stat label="Revenue" value={usd(s.revenue)} />
        <Stat label="Avg order value" value={usd(s.aov)} />
        <Stat label="Est. contribution" value={usd(s.contributionTotal)} sub="after production, shipping, fees" />
        <Stat label="Refund rate" value={`${(s.refundRate * 100).toFixed(1)}%`} tone={s.refundRate > 0.05 ? "red" : undefined} />
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Daily orders" sub="Last 60 days" />{series.length ? <div className="p-2"><TimeArea data={series} x="date" y="orders" name="Orders" /></div> : <Empty icon={BarChart3} title="No order history yet" sub="Daily metrics are computed from synced orders." />}</Card>
        <Card><CardHeader title="Daily revenue" sub="Last 60 days" />{series.length ? <div className="p-2"><TimeArea data={series} x="date" y="revenue" name="Revenue" fmt={(n) => usd(n, 0)} /></div> : <Empty icon={BarChart3} title="No revenue yet" />}</Card>
      </div>
      <div className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Breakdown title="Top designs" rows={s.byDesign} />
        <Breakdown title="Collections" rows={s.byCollection} />
        <Breakdown title="Garment colours" rows={s.byColor} />
        <Breakdown title="Channels" rows={s.byChannel} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={<span className="flex items-center gap-1.5"><Trophy className="h-4 w-4" />Sales milestones</span>} sub="Progress uses measured counts (7-day average for orders/day)." />
          <ol className="divide-y divide-line">
            {q.data.milestones.map((m) => (
              <li key={m.stage} className="flex items-center gap-3 px-4 py-2.5">
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${m.reached ? "bg-ok text-white" : "bg-surface-2 text-muted"}`}>{m.reached ? <Check className="h-3.5 w-3.5" /> : m.stage}</span>
                <div className="min-w-0 flex-1"><div className="text-sm">{m.title}</div><Progress value={m.pct} tone={m.reached ? "green" : "blue"} className="mt-1" /></div>
                <span className="w-24 text-right text-xs tabular-nums text-muted">{+m.current.toFixed(1)} / {m.target}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <CardHeader title="Gap to target" sub="What it takes to reach your daily order target" />
          <div className="space-y-3 p-4 text-sm">
            {g.conversionIsAssumption && <Notice tone="blue">No channel has reported visitor sessions yet, so conversion uses your assumption ({(g.conversionRateUsed * 100).toFixed(1)}%). Connect store analytics to replace it with a measured rate.</Notice>}
            <dl className="grid grid-cols-2 gap-y-2">
              <dt className="text-muted">Conversion rate</dt><dd className="text-right">{(g.conversionRateUsed * 100).toFixed(2)}% <Badge tone={g.conversionIsAssumption ? "amber" : "green"}>{g.conversionIsAssumption ? "assumed" : "measured"}</Badge></dd>
              <dt className="text-muted">Visitors needed / day</dt><dd className="text-right tabular-nums">{Number.isFinite(g.requiredDailyVisitors) ? g.requiredDailyVisitors.toLocaleString() : "—"}</dd>
              <dt className="text-muted">Current visitors / day</dt><dd className="text-right tabular-nums">{g.currentDailyVisitors?.toFixed(0) ?? "not reported"}</dd>
              <dt className="text-muted">Traffic gap</dt><dd className="text-right tabular-nums">{g.trafficGap?.toLocaleString() ?? "—"}</dd>
              <dt className="text-muted">Orders / product / day</dt><dd className="text-right tabular-nums">{g.ordersPerProductPerDay?.toFixed(3) ?? "no sales yet"}</dd>
              <dt className="text-muted">Live products needed</dt><dd className="text-right tabular-nums">{g.productsRequired?.toLocaleString() ?? "needs measured sell-through"}</dd>
            </dl>
          </div>
        </Card>
      </div>
    </>
  );
}
