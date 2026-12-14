"use client";
import Link from "next/link";
import { useState } from "react";
import { Activity, AlertTriangle, ArrowRight, Bot, CheckCircle2, DollarSign, LayoutDashboard, Package, ShoppingBag, Sparkles, Target } from "lucide-react";
import { useApi } from "@/lib/client";
import { usd, num } from "@/lib/format";
import { Card, CardHeader, PageHeader, Stat, Skeleton, Progress, Notice, Button, Tabs } from "@/components/ui";
import { TimeArea, Bars } from "@/components/charts";
import { ActivityFeed } from "@/components/feed";
import type { DesignCardData } from "@/components/design/types";
import { Thumb } from "@/components/design/card";

interface Overview {
  report: { nextMilestone: string; bottlenecks: string[]; date: string };
  pipeline: { key: string; label: string; count: number; href: string }[];
  series: { date: string; orders: number; revenue: number; designs: number; approved: number }[];
  kpis: Record<string, number>;
  projection: { contributionPerOrder: number; monthlyRevenue: number; monthlyContribution: number; requiredDailyVisitors: number; operatingProfitMonthly: number };
  attention: DesignCardData[];
  hasDemo: boolean;
}

export default function OverviewPage() {
  const q = useApi<Overview>("/api/overview", { refetchInterval: 10_000 });
  const [chart, setChart] = useState<"orders" | "revenue">("orders");
  const k = q.data?.kpis;
  return (
    <>
      <PageHeader icon={LayoutDashboard} title="Executive Overview" sub="Live state of the business — every number comes from real orders, tasks and expenses (demo records are excluded)." actions={<><Button variant="outline" onClick={() => (location.href = "/studio?generate=1")}><Sparkles className="h-4 w-4" />Generate designs</Button><Button variant="primary" onClick={() => (location.href = "/approvals")}>Review approvals{k?.pendingApprovals ? ` (${k.pendingApprovals})` : ""}</Button></>} />
      {q.data?.hasDemo && <Notice className="mb-4" title="Demo data present">Sample records marked DEMO are shown in lists but excluded from every metric on this page.</Notice>}
      {!k ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
          <Stat label="Orders today" value={num(k.ordersToday)} sub={`target ${k.targetDaily}/day`} icon={ShoppingBag} href="/orders" />
          <Stat label="Revenue today" value={usd(k.revenueToday, 0)} sub={`${usd(k.revenue30d, 0)} last 30d`} icon={DollarSign} href="/analytics" />
          <Stat label="Designs today" value={num(k.designsToday)} sub={`${k.approvedTotal} approved total`} icon={Sparkles} href="/studio" />
          <Stat label="Pending approval" value={num(k.pendingApprovals)} tone={k.pendingApprovals > 40 ? "amber" : undefined} icon={CheckCircle2} href="/approvals" />
          <Stat label="Published products" value={num(k.publishedProducts)} sub={`${k.liveListings} live listings`} icon={Package} href="/products" />
          <Stat label="Active agents" value={`${k.activeAgents}/12`} sub={`${k.runningTasks} running · ${k.queuedTasks} queued`} icon={Bot} href="/agents" />
          <Stat label="Failed tasks (24h)" value={num(k.failedTasks24h)} tone={k.failedTasks24h ? "red" : undefined} icon={AlertTriangle} href="/agents" />
          <Stat label="AI spend today" value={usd(k.aiSpendToday)} sub={`budget ${usd(k.aiBudgetDaily, 0)}/day`} tone={k.aiSpendToday > k.aiBudgetDaily * 0.8 ? "amber" : undefined} icon={Activity} href="/finance" />
        </div>
      )}

      <Card className="mt-4">
        <CardHeader title="Operating pipeline" sub="Click a stage to open its queue" />
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-b-xl bg-line sm:grid-cols-4 xl:grid-cols-8">
          {(q.data?.pipeline ?? Array.from({ length: 8 }, (_, i) => ({ key: String(i), label: "…", count: 0, href: "#" }))).map((s, i) => (
            <Link key={s.key} href={s.href} className="group relative bg-surface p-3 transition-colors hover:bg-surface-2">
              <div className="text-[11px] text-muted">{i + 1}. {s.label}</div>
              <div className="mt-1 flex items-end justify-between">
                <span className="text-xl font-semibold tabular-nums">{s.count}</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
            </Link>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Sales — last 30 days" sub="From synced channel orders" actions={<Tabs value={chart} onChange={setChart} items={[{ value: "orders", label: "Orders" }, { value: "revenue", label: "Revenue" }]} />} />
          <div className="p-3">{q.data ? <TimeArea data={q.data.series} x="date" y={chart} name={chart === "orders" ? "Orders" : "Revenue"} fmt={chart === "revenue" ? (n) => usd(n, 0) : undefined} /> : <Skeleton className="h-[200px]" />}</div>
          {q.data && q.data.series.every((s) => s.orders === 0) && <p className="px-4 pb-3 text-xs text-muted">No orders synced yet. Connect a store in Integrations; orders appear here after the first sync.</p>}
        </Card>
        <Card>
          <CardHeader title="Path to 100 orders/day" sub="Next milestone" />
          <div className="space-y-3 p-4">
            {q.data ? (
              <>
                <div className="text-sm font-medium">{q.data.report.nextMilestone}</div>
                <Progress value={Number(q.data.report.nextMilestone.match(/(\d+)%/)?.[1] ?? 0)} tone="green" />
                <dl className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div><dt className="text-muted">Contribution / order</dt><dd className="font-semibold">{usd(q.data.projection.contributionPerOrder)}</dd></div>
                  <div><dt className="text-muted">Visitors needed / day</dt><dd className="font-semibold">{num(q.data.projection.requiredDailyVisitors)}</dd></div>
                  <div><dt className="text-muted">Revenue @ target / mo</dt><dd className="font-semibold">{usd(q.data.projection.monthlyRevenue, 0)}</dd></div>
                  <div><dt className="text-muted">Operating profit / mo</dt><dd className="font-semibold">{usd(q.data.projection.operatingProfitMonthly, 0)}</dd></div>
                </dl>
                <Link href="/analytics" className="flex items-center gap-1 text-xs font-medium text-info"><Target className="h-3.5 w-3.5" />Growth milestones →</Link>
              </>
            ) : <Skeleton className="h-32" />}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Waiting for your approval" actions={<Link href="/approvals" className="text-xs font-medium text-info">Open Approval Center →</Link>} />
          {q.data?.attention.length ? (
            <div className="grid grid-cols-3 gap-3 p-3 sm:grid-cols-6">
              {q.data.attention.map((d) => (
                <Link key={d.id} href={`/designs/${d.id}/preview`} className="group overflow-hidden rounded-lg border border-line">
                  <Thumb d={d} />
                  <div className="truncate px-2 py-1 text-[11px] font-medium">{d.name}</div>
                </Link>
              ))}
            </div>
          ) : <p className="p-4 text-sm text-muted">Nothing waiting.</p>}
          <div className="border-t border-line p-3">
            <div className="mb-1 text-xs font-medium text-muted">Design throughput (30 days)</div>
            {q.data && <Bars data={q.data.series} x="date" series={[{ key: "designs", name: "Generated" }, { key: "approved", name: "Approved" }]} height={160} />}
          </div>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Bottlenecks & alerts" sub="From the COO agent" />
            <div className="space-y-2 p-4 text-sm">
              {q.data?.report.bottlenecks.length ? q.data.report.bottlenecks.map((b) => <div key={b} className="flex gap-2"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />{b}</div>) : <p className="text-muted">No bottlenecks detected.</p>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Live agent activity" actions={<Link href="/activity" className="text-xs text-info">All →</Link>} />
            <div className="max-h-[420px] overflow-y-auto"><ActivityFeed limit={20} /></div>
          </Card>
        </div>
      </div>
    </>
  );
}
