import { route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { ChannelListing, Design, Order, SalesMetric } from "@/lib/types";
import { salesSummary } from "@/lib/services/operations";
import { milestones, gap } from "@/lib/engine/milestones";
import { getSettings } from "@/lib/services/settings";

export const GET = route(async () => {
  await requireRole("viewer");
  const [summary, metrics, designs, listings, orders, s] = await Promise.all([salesSummary(), db.list<SalesMetric>("sales_metrics"), db.list<Design>("designs"), db.list<ChannelListing>("channel_listings"), db.list<Order>("orders"), getSettings()]);
  const real = orders.filter((o) => !o.demo);
  const last7 = real.filter((o) => Date.now() - new Date(o.createdAt).getTime() < 7 * 86400_000);
  const m7 = metrics.filter((m) => Date.now() - new Date(m.date).getTime() < 7 * 86400_000);
  const sessions = m7.some((m) => m.sessions !== undefined) ? m7.reduce((a, m) => a + (m.sessions ?? 0), 0) : undefined;
  const live = listings.filter((l) => l.status === "live" && !l.demo).length;
  const input = {
    approvedDesigns: designs.filter((d) => d.approvedVersionId && !d.demo).length,
    liveProducts: live,
    avgDailyOrders7d: last7.length / 7,
    bestDayOrders: Math.max(0, ...metrics.map((m) => m.orders)),
    revenueToDate: real.filter((o) => o.status !== "refunded").reduce((a, o) => a + o.total, 0),
    sessions7d: sessions,
    orders7d: last7.length,
    ordersPerProductPerDay: live && last7.length ? last7.length / 7 / live : undefined,
  };
  return { summary, metrics: metrics.sort((a, b) => a.date.localeCompare(b.date)), milestones: milestones(input), gap: gap(input, s.dailyOrderTarget, s.finance.conversionRate), input };
});
