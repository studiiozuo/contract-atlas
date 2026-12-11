import "server-only";
// Read models for the dashboards. Received payouts are the only "revenue".
import { db } from "./db/store";
import { series, summarize, type Bucket } from "./engine/finance";
import { officeLevel } from "./engine/progression";
import { getLimits, spentToday } from "./budget";
import { getSettings } from "./org";

export async function ledger(orgId: string) {
  const s = db();
  const [payouts, rewards, submissions, expenses] = await Promise.all([s.list("payouts", orgId), s.list("reward_transactions", orgId), s.list("campaign_submissions", orgId), s.list("expenses", orgId)]);
  return { payouts, rewards, submissions, expenses };
}

export async function commandCenter(orgId: string) {
  const s = db();
  const l = await ledger(orgId);
  const now = new Date();
  const day = new Date(now.toISOString().slice(0, 10) + "T00:00:00Z");
  const week = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86400000);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [agents, campaigns, clips, posts, metrics, tasks, settings, limits, approvals] = await Promise.all([
    s.list("agents", orgId), s.list("campaigns", orgId), s.count("rendered_clips", orgId), s.count("published_posts", orgId), s.list("view_metrics", orgId),
    s.list("agent_tasks", orgId, { status: ["queued", "running", "waiting_dependencies", "blocked", "dead_letter", "waiting_approval"] }), getSettings(orgId), getLimits(orgId),
    s.count("approval_requests", orgId, { status: "pending" }),
  ]);
  const latest = new Map<string, number>();
  for (const m of [...metrics].sort((a, b) => a.captured_at.localeCompare(b.captured_at))) latest.set(m.published_post_id, m.eligible_views);
  const all = summarize(l);
  const lifetime = all.received_usd;
  return {
    received: { today: summarize(l, day).received_usd, week: summarize(l, week).received_usd, month: summarize(l, month).received_usd, lifetime },
    pending_approved_usd: all.pending_approved_usd, estimated_usd: +(all.estimated_usd + all.submitted_usd).toFixed(2),
    eligible_views: [...latest.values()].reduce((a, b) => a + b, 0), clips_produced: clips, clips_published: posts,
    approval_rate: all.approval_rate, active_agents: agents.filter((a) => !["IDLE", "COMPLETED"].includes(a.status) && !a.paused).length, total_agents: agents.length,
    active_campaigns: campaigns.filter((c) => c.status === "ACTIVE").length, operating_expenses_usd: all.expenses_usd, net_realized_usd: all.realized_net_usd,
    queue: Object.fromEntries(["queued", "running", "waiting_dependencies", "blocked", "dead_letter", "waiting_approval"].map((st) => [st, tasks.filter((t) => t.status === st).length])),
    pending_approvals: approvals, settings, limits, spent_today_usd: await spentToday(orgId), office: officeLevel(lifetime),
  };
}

export async function revenueSeries(orgId: string, bucket: Bucket, from?: Date, to?: Date) {
  return series(await ledger(orgId), bucket, from, to);
}

export async function revenueCenter(orgId: string, from?: Date, to?: Date) {
  const s = db();
  const l = await ledger(orgId);
  const [campaigns, projects, posts, metrics] = await Promise.all([s.list("campaigns", orgId), s.list("clip_projects", orgId), s.list("published_posts", orgId), s.list("view_metrics", orgId)]);
  const sum = summarize(l, from, to);
  const perCampaign = campaigns.map((c) => {
    const received = l.payouts.filter((p) => p.campaign_id === c.id).reduce((a, p) => a + p.amount_usd, 0);
    const cost = l.expenses.filter((e) => e.campaign_id === c.id).reduce((a, e) => a + e.amount_usd, 0);
    const subs = l.submissions.filter((x) => x.campaign_id === c.id);
    const eligible = subs.reduce((a, x) => a + x.eligible_views, 0);
    return { id: c.id, name: c.name, status: c.status, received_usd: +received.toFixed(2), cost_usd: +cost.toFixed(4), profit_usd: +(received - cost).toFixed(2), submissions: subs.length, eligible_views: eligible, reward_per_1k_eligible: eligible ? +((received / eligible) * 1000).toFixed(3) : null, cost_per_1k_views: eligible ? +((cost / eligible) * 1000).toFixed(4) : null };
  });
  const perClip = posts.map((p) => {
    const proj = projects.find((x) => x.id === p.clip_project_id);
    const sub = l.submissions.find((x) => x.published_post_id === p.id);
    const received = l.payouts.filter((x) => sub && x.campaign_submission_id === sub.id).reduce((a, x) => a + x.amount_usd, 0);
    const views = metrics.filter((m) => m.published_post_id === p.id).sort((a, b) => b.captured_at.localeCompare(a.captured_at))[0]?.views ?? 0;
    return { post_id: p.id, title: proj?.title ?? "", url: p.url, platform: p.platform, views, status: sub?.status ?? "not_submitted", estimated_usd: sub?.estimated_reward_usd ?? 0, approved_usd: sub?.approved_reward_usd ?? null, received_usd: +received.toFixed(2), cost_usd: proj?.production_cost_usd ?? 0, profit_usd: +(received - (proj?.production_cost_usd ?? 0)).toFixed(2) };
  });
  const monthly = series(l, "month");
  const byCategory = new Map<string, number>();
  for (const e of l.expenses) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount_usd);
  return { summary: sum, per_campaign: perCampaign, per_clip: perClip, monthly_costs: monthly.map((m) => ({ period: m.period, expenses: m.expenses })), expenses_by_category: [...byCategory.entries()].map(([k, v]) => ({ category: k, usd: +v.toFixed(4) })), cash_flow: series(l, "day", from, to) };
}
