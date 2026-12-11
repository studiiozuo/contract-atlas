// Financial Analyst model + revenue math. Predictions are always labelled as such.
import type { Campaign, CampaignSubmission, Expense, Payout, RewardTransaction } from "../db/types";

export interface History { measured_posts: number; avg_eligible_views: number | null; approval_rate: number | null }
export interface Weights { rate: number; budget: number; time: number; approval: number; net: number }
export const DEFAULT_WEIGHTS: Weights = { rate: 30, budget: 20, time: 15, approval: 15, net: 20 };
export const PRIOR = { eligible_views_per_clip: 3000, approval_probability: 0.5 };

export interface Qualification {
  kind: "prediction";
  basis: "org_history" | "conservative_prior";
  est_eligible_views_per_clip: number;
  approval_probability: number;
  gross_reward_per_clip_usd: number;
  expected_reward_per_clip_usd: number;
  production_cost_per_clip_usd: number;
  expected_net_per_clip_usd: number;
  budget_exhaustion_risk: "low" | "medium" | "high" | "unknown";
  payout_uncertainty: "low" | "medium" | "high";
  min_payout_reachable_with_clips: number | null;
  profitability_score: number;
  components: Record<keyof Weights, number>;
  /** weights used for this score (components are 0–1; score = Σ weight × component) */
  weights: Weights;
  notes: string[];
  computed_at: string;
}

const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

export function qualifyCampaign(c: Campaign, h: History, costPerClipUsd: number, w: Weights = DEFAULT_WEIGHTS, now = new Date()): Qualification {
  const notes: string[] = [];
  const useHistory = h.measured_posts >= 3 && h.avg_eligible_views !== null;
  const views = useHistory ? h.avg_eligible_views! : PRIOR.eligible_views_per_clip;
  const approval = h.approval_rate !== null && h.measured_posts >= 3 ? h.approval_rate : PRIOR.approval_probability;
  if (!useHistory) notes.push(`Fewer than 3 measured posts — using a conservative prior of ${PRIOR.eligible_views_per_clip.toLocaleString()} eligible views/clip.`);
  const gross = (views / 1000) * c.rate_per_1k_usd;
  const capped = c.max_reward_per_submission_usd ? Math.min(gross, c.max_reward_per_submission_usd) : gross;
  if (c.max_reward_per_submission_usd && gross > c.max_reward_per_submission_usd) notes.push(`Capped by max reward per submission ($${c.max_reward_per_submission_usd}).`);
  const expected = capped * approval;
  const net = expected - costPerClipUsd;

  let risk: Qualification["budget_exhaustion_risk"] = "unknown";
  if (c.remaining_budget_usd !== null && c.total_budget_usd) {
    const left = c.remaining_budget_usd / c.total_budget_usd;
    risk = left < 0.15 ? "high" : left < 0.4 ? "medium" : "low";
  } else if (c.remaining_budget_usd !== null) risk = c.remaining_budget_usd < 200 ? "high" : c.remaining_budget_usd < 1000 ? "medium" : "low";

  const uncertainty: Qualification["payout_uncertainty"] = !useHistory || risk === "unknown" ? "high" : risk === "high" ? "medium" : "low";
  const minClips = c.min_payout_usd && expected > 0 ? Math.ceil(c.min_payout_usd / expected) : null;
  if (minClips && minClips > 5) notes.push(`Needs ~${minClips} approved clips to reach the $${c.min_payout_usd} minimum payout.`);

  const daysLeft = c.expires_at ? (new Date(c.expires_at).getTime() - now.getTime()) / 86400000 : null;
  const comp = {
    rate: clamp(c.rate_per_1k_usd / 3),
    budget: risk === "low" ? 1 : risk === "medium" ? 0.6 : risk === "high" ? 0.2 : 0.4,
    time: daysLeft === null ? 0.5 : daysLeft <= 0 ? 0 : clamp(daysLeft / 21),
    approval: clamp(approval),
    net: net <= 0 ? 0 : clamp(net / 10),
  };
  const totalW = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  const score = Math.round((Object.keys(comp) as (keyof Weights)[]).reduce((a, k) => a + comp[k] * w[k], 0) / totalW * 100);
  return {
    kind: "prediction", basis: useHistory ? "org_history" : "conservative_prior",
    est_eligible_views_per_clip: Math.round(views), approval_probability: +approval.toFixed(3),
    gross_reward_per_clip_usd: +gross.toFixed(2), expected_reward_per_clip_usd: +expected.toFixed(2),
    production_cost_per_clip_usd: +costPerClipUsd.toFixed(4), expected_net_per_clip_usd: +net.toFixed(2),
    budget_exhaustion_risk: risk, payout_uncertainty: uncertainty, min_payout_reachable_with_clips: minClips,
    profitability_score: score, weights: { ...w }, components: Object.fromEntries(Object.entries(comp).map(([k, v]) => [k, +v.toFixed(3)])) as Record<keyof Weights, number>,
    notes, computed_at: now.toISOString(),
  };
}

export function rewardForViews(c: Pick<Campaign, "rate_per_1k_usd" | "max_reward_per_submission_usd">, eligibleViews: number) {
  const gross = (eligibleViews / 1000) * c.rate_per_1k_usd;
  return +(c.max_reward_per_submission_usd ? Math.min(gross, c.max_reward_per_submission_usd) : gross).toFixed(2);
}

export interface TargetPlanRow { campaign_id: string; name: string; rate_per_1k_usd: number; allocated_usd: number; eligible_views_needed: number; clips_needed: number | null; limited_by: string | null }
export interface TargetPlan { target_usd: number; already_received_usd: number; remaining_usd: number; feasible: boolean; rows: TargetPlanRow[]; unallocated_usd: number; note: string }

/** Required eligible views to reach an income target, using actual campaign rates, per-submission caps and remaining budgets. */
export function planForTarget(targetUsd: number, receivedUsd: number, campaigns: Campaign[], avgEligibleViewsPerClip: number | null): TargetPlan {
  let left = Math.max(0, targetUsd - receivedUsd);
  const rows: TargetPlanRow[] = [];
  const usable = campaigns.filter((c) => c.rate_per_1k_usd > 0 && ["ACTIVE", "APPROVED"].includes(c.status)).sort((a, b) => b.rate_per_1k_usd - a.rate_per_1k_usd);
  for (const c of usable) {
    if (left <= 0) break;
    const cap = c.remaining_budget_usd ?? Infinity;
    const alloc = Math.min(left, cap);
    if (alloc <= 0) continue;
    const views = Math.ceil((alloc / c.rate_per_1k_usd) * 1000);
    let clips: number | null = null;
    let limitedBy: string | null = cap < left ? "remaining campaign budget" : null;
    if (c.max_reward_per_submission_usd) {
      const perClip = avgEligibleViewsPerClip ? Math.min(rewardForViews(c, avgEligibleViewsPerClip), c.max_reward_per_submission_usd) : c.max_reward_per_submission_usd;
      clips = Math.ceil(alloc / perClip);
      if (!avgEligibleViewsPerClip) limitedBy = limitedBy ?? "max reward per submission";
    } else if (avgEligibleViewsPerClip) clips = Math.ceil(views / avgEligibleViewsPerClip);
    rows.push({ campaign_id: c.id, name: c.name, rate_per_1k_usd: c.rate_per_1k_usd, allocated_usd: +alloc.toFixed(2), eligible_views_needed: views, clips_needed: clips, limited_by: limitedBy });
    left -= alloc;
  }
  return {
    target_usd: targetUsd, already_received_usd: receivedUsd, remaining_usd: Math.max(0, targetUsd - receivedUsd),
    feasible: left <= 0.005, rows, unallocated_usd: +Math.max(0, left).toFixed(2),
    note: usable.length ? "Based on recorded campaign rates and budgets; views are eligible views, clips use your measured average when available." : "No approved/active campaigns with a recorded rate.",
  };
}

export interface Ledger { payouts: Payout[]; rewards: RewardTransaction[]; submissions: CampaignSubmission[]; expenses: Expense[] }
export interface RevenueSummary {
  received_usd: number; pending_approved_usd: number; estimated_usd: number; submitted_usd: number; approved_usd: number; rejected_usd: number;
  expenses_usd: number; realized_net_usd: number; approval_rate: number | null; avg_payout_delay_days: number | null;
}
const sum = (xs: number[]) => +xs.reduce((a, b) => a + b, 0).toFixed(2);

export function summarize(l: Ledger, from?: Date, to?: Date): RevenueSummary {
  const inRange = (iso: string) => (!from || new Date(iso) >= from) && (!to || new Date(iso) < to);
  const received = sum(l.payouts.filter((p) => inRange(p.received_at)).map((p) => p.amount_usd));
  const byKind = (k: string) => sum(l.rewards.filter((r) => r.kind === k && inRange(r.occurred_at)).map((r) => r.amount_usd));
  const approvedSubs = l.submissions.filter((s) => s.status === "approved");
  const paidIds = new Set(l.payouts.filter((p) => p.campaign_submission_id).map((p) => p.campaign_submission_id));
  const pending = sum(approvedSubs.filter((s) => !paidIds.has(s.id)).map((s) => s.approved_reward_usd ?? 0));
  const decided = l.submissions.filter((s) => ["approved", "rejected", "paid"].includes(s.status));
  const approvalRate = decided.length ? decided.filter((s) => s.status !== "rejected").length / decided.length : null;
  const delays = l.payouts.filter((p) => p.kind === "payout" && p.campaign_submission_id).map((p) => {
    const s = l.submissions.find((x) => x.id === p.campaign_submission_id);
    return s?.submitted_at ? (new Date(p.received_at).getTime() - new Date(s.submitted_at).getTime()) / 86400000 : null;
  }).filter((x): x is number => x !== null);
  const expenses = sum(l.expenses.filter((e) => inRange(e.incurred_at)).map((e) => e.amount_usd));
  return {
    received_usd: received, pending_approved_usd: pending, estimated_usd: byKind("estimated"), submitted_usd: byKind("submitted"),
    approved_usd: byKind("approved"), rejected_usd: byKind("rejected"), expenses_usd: expenses, realized_net_usd: +(received - expenses).toFixed(2),
    approval_rate: approvalRate === null ? null : +approvalRate.toFixed(3),
    avg_payout_delay_days: delays.length ? +(delays.reduce((a, b) => a + b, 0) / delays.length).toFixed(1) : null,
  };
}

export type Bucket = "day" | "week" | "month";
export function bucketKey(iso: string, b: Bucket) {
  const d = new Date(iso);
  if (b === "month") return iso.slice(0, 7);
  if (b === "week") {
    const day = (d.getUTCDay() + 6) % 7;
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
    return m.toISOString().slice(0, 10);
  }
  return iso.slice(0, 10);
}
/** cash-flow series: received payouts vs expenses per bucket, with cumulative net */
export function series(l: Ledger, b: Bucket, from?: Date, to?: Date) {
  const map = new Map<string, { period: string; received: number; expenses: number }>();
  const touch = (k: string) => map.get(k) ?? map.set(k, { period: k, received: 0, expenses: 0 }).get(k)!;
  const inRange = (iso: string) => (!from || new Date(iso) >= from) && (!to || new Date(iso) < to);
  for (const p of l.payouts) if (inRange(p.received_at)) touch(bucketKey(p.received_at, b)).received += p.amount_usd;
  for (const e of l.expenses) if (inRange(e.incurred_at)) touch(bucketKey(e.incurred_at, b)).expenses += e.amount_usd;
  let cum = 0;
  return [...map.values()].sort((a, z) => a.period.localeCompare(z.period)).map((r) => {
    cum += r.received - r.expenses;
    return { ...r, received: +r.received.toFixed(2), expenses: +r.expenses.toFixed(4), net: +(r.received - r.expenses).toFixed(2), cumulative_net: +cum.toFixed(2) };
  });
}
