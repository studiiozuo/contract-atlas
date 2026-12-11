import "server-only";
import { db } from "../db/store";
import { planForTarget } from "../engine/finance";
import { revenueCenter } from "../metrics";
import { growthStats } from "../orchestrator/handlers";
import { getSettings } from "../org";

/** Read model for the Revenue Center (all ledgers kept separate; only payouts are cash). */
export async function revenueView(orgId: string, from?: Date, to?: Date) {
  const s = db();
  const [rc, lifetime, settings, payouts, subs, campaigns, growth] = await Promise.all([
    revenueCenter(orgId, from, to), revenueCenter(orgId), getSettings(orgId),
    s.list("payouts", orgId, {}, { orderBy: "received_at", desc: true }),
    s.list("campaign_submissions", orgId, { status: "approved" }),
    s.list("campaigns", orgId), growthStats(orgId),
  ]);
  const measured = growth.rows.filter((r) => r.measured);
  const avgEligible = measured.length ? Math.round(measured.reduce((a, r) => a + r.eligible_views, 0) / measured.length) : null;
  const plan = planForTarget(settings.income_target_usd, lifetime.summary.received_usd, campaigns, avgEligible);
  const reversed = new Set(payouts.filter((p) => p.kind === "reversal").map((p) => p.payout_reference));
  const name = new Map(campaigns.map((c) => [c.id, c.name]));
  return {
    ...rc, lifetime_received_usd: lifetime.summary.received_usd, income_target_usd: settings.income_target_usd, plan, avg_eligible_views_per_clip: avgEligible,
    payouts: payouts.map((p) => ({ ...p, campaign: p.campaign_id ? name.get(p.campaign_id) ?? "" : "", reversed: p.kind === "payout" && reversed.has(p.payout_reference) })),
    approved_submissions: subs.map((x) => ({ id: x.id, label: `${name.get(x.campaign_id) ?? "Campaign"} · ${x.url}`, approved_reward_usd: x.approved_reward_usd })),
  };
}
export type RevenueView = Awaited<ReturnType<typeof revenueView>>;
