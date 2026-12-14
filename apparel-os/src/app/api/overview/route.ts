import { route, touchOrigin } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { AgentTask, ChannelListing, Design, Order, Product, SalesMetric, SupplierMapping, Trend } from "@/lib/types";
import { executiveReport } from "@/lib/services/operations";
import { getSettings } from "@/lib/services/settings";
import { calculate } from "@/lib/engine/finance";
import { allAgentConfigs } from "@/lib/agents/queue";
import { dayKey } from "@/lib/format";
import { designCards } from "@/lib/views";

export const GET = route(async () => {
  await requireRole("viewer");
  await touchOrigin();
  const [report, designs, products, listings, orders, metrics, tasks, mappings, trends, settings, configs] = await Promise.all([
    executiveReport(),
    db.list<Design>("designs"),
    db.list<Product>("products"),
    db.list<ChannelListing>("channel_listings"),
    db.list<Order>("orders"),
    db.list<SalesMetric>("sales_metrics"),
    db.list<AgentTask>("agent_tasks"),
    db.list<SupplierMapping>("supplier_mappings"),
    db.list<Trend>("trends"),
    getSettings(),
    allAgentConfigs(),
  ]);
  const real = orders.filter((o) => !o.demo);
  const count = (f: (d: Design) => boolean) => designs.filter(f).length;
  const pipeline = [
    { key: "trends", label: "Trend Discovery", count: trends.filter((t) => t.status !== "dismissed").length, href: "/trends" },
    { key: "generation", label: "Design Generation", count: count((d) => ["queued", "generating", "processing"].includes(d.status)), href: "/studio" },
    { key: "qc", label: "Quality Control", count: count((d) => d.status === "quality_review"), href: "/approvals?status=quality_review" },
    { key: "approval", label: "Human Approval", count: count((d) => ["pending_approval", "revision_requested"].includes(d.status)), href: "/approvals" },
    { key: "mapping", label: "Product Mapping", count: mappings.filter((m) => m.status !== "verified").length, href: "/fulfillment" },
    { key: "publishing", label: "Publishing", count: listings.filter((l) => ["draft", "validating", "publishing", "channel_draft", "failed"].includes(l.status)).length, href: "/publisher" },
    { key: "orders", label: "Orders", count: real.filter((o) => o.status === "paid").length, href: "/orders" },
    { key: "fulfillment", label: "Fulfillment", count: real.filter((o) => ["in_production", "shipped", "exception"].includes(o.status)).length, href: "/orders?status=in_production" },
  ];
  const days = Array.from({ length: 30 }, (_, i) => dayKey(new Date(Date.now() - (29 - i) * 86400_000)));
  const series = days.map((d) => {
    const m = metrics.find((x) => x.date === d);
    return { date: d.slice(5), orders: m?.orders ?? 0, revenue: m?.revenue ?? 0, designs: designs.filter((x) => !x.demo && x.createdAt.startsWith(d)).length, approved: designs.filter((x) => !x.demo && x.approvedVersionId && x.updatedAt.startsWith(d)).length };
  });
  const projection = calculate({ ...settings.finance, dailyOrderTarget: settings.dailyOrderTarget });
  const since = new Date(Date.now() - 86400_000).toISOString();
  const attention = (await designCards(designs.filter((d) => d.status === "pending_approval").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6)));
  return {
    report,
    pipeline,
    series,
    kpis: {
      ordersToday: report.ordersToday,
      revenueToday: report.revenueToday,
      targetDaily: settings.dailyOrderTarget,
      designsToday: report.designsToday,
      pendingApprovals: report.pendingApprovals,
      approvedTotal: report.approvedTotal,
      publishedProducts: products.filter((p) => p.status === "published" && !p.demo).length,
      liveListings: listings.filter((l) => l.status === "live" && !l.demo).length,
      activeAgents: configs.filter((c) => c.status === "active").length,
      runningTasks: tasks.filter((t) => t.status === "running").length,
      queuedTasks: tasks.filter((t) => t.status === "pending").length,
      failedTasks24h: tasks.filter((t) => t.status === "failed" && (t.finishedAt ?? "") >= since).length,
      aiSpendToday: report.aiSpendToday,
      aiBudgetDaily: settings.budgets.aiDailyUsd,
      aiSpendMonth: report.aiSpendMonth,
      aiBudgetMonthly: settings.budgets.aiMonthlyUsd,
      revenue30d: metrics.filter((m) => days.includes(m.date)).reduce((a, m) => a + m.revenue, 0),
      orders30d: metrics.filter((m) => days.includes(m.date)).reduce((a, m) => a + m.orders, 0),
    },
    projection,
    attention,
    hasDemo: designs.some((d) => d.demo) || orders.some((o) => o.demo),
  };
});
