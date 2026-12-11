import "server-only";
// Read models for workforce pages: one load of the workspace plus derived views.
import { attributeRevenue, financeSummary, isCollected, periodStart, revenueClasses, type FinanceInput } from "./finance";
import { agentSlots, hqLevelFor, levelInfo, nextPromotionRequirement, qualityScore } from "./progression";
import { deriveAgentState } from "./qa";
import { scoreOpportunity, type ScoreBreakdown } from "./scoring";
import { getAgents, getDepartments, getSettings } from "./ops";
import type { PwStore } from "./store";
import type * as T from "./types";

export async function loadWorkspace(store: PwStore) {
  const [agents, departments, settings] = await Promise.all([getAgents(store), getDepartments(store), getSettings(store)]);
  const L = <X>(c: Parameters<PwStore["list"]>[0]) => store.list<X>(c);
  const [opportunities, proposals, clients, contracts, projects, tasks, deliverables, reviews, approvals, payments, refunds, expenses, apiUsage, invoices, events, ledger, achievements, promotions, training, upgrades, orders, notifications, jobs, audit, workstations, memories] = await Promise.all([
    L<T.Opportunity>("opportunities"), L<T.Proposal>("proposals"), L<T.Client>("clients"), L<T.Contract>("contracts"), L<T.Project>("projects"), L<T.Task>("tasks"),
    L<T.Deliverable>("deliverables"), L<T.QualityReview>("quality_reviews"), L<T.Approval>("approvals"), L<T.Payment>("payments"), L<T.Refund>("refunds"), L<T.Expense>("expenses"),
    L<T.ApiUsage>("api_usage"), L<T.Invoice>("invoices"), L<T.AgentEvent>("agent_events"), L<T.XpTransaction>("agent_experience_transactions"), L<T.AgentAchievement>("agent_achievements"),
    L<T.AgentPromotion>("agent_promotions"), L<T.AgentTraining>("agent_training"), L<T.HeadquartersUpgrade>("headquarters_upgrades"), L<T.Order>("orders"), L<T.Notification>("notifications"),
    L<T.Job>("jobs"), L<T.AuditLog>("audit_logs"), L<T.AgentWorkstation>("agent_workstations"), L<T.AgentMemory>("agent_memories"),
  ]);
  return { env: store.env, agents, departments, settings, opportunities, proposals, clients, contracts, projects, tasks, deliverables, reviews, approvals, payments, refunds, expenses, apiUsage, invoices, events, ledger, achievements, promotions, training, upgrades, orders, notifications, jobs, audit, workstations, memories };
}
export type Workspace = Awaited<ReturnType<typeof loadWorkspace>>;

export const financeInput = (w: Workspace): FinanceInput => ({ payments: w.payments, refunds: w.refunds, expenses: w.expenses, apiUsage: w.apiUsage, contracts: w.contracts, invoices: w.invoices, opportunities: w.opportunities, projects: w.projects });

export function hqStatus(w: Workspace) {
  const classes = revenueClasses(financeInput(w));
  return { netCollected: classes.netCollected, hq: hqLevelFor(classes.netCollected), slots: agentSlots(classes.netCollected) };
}

export function scoredOpportunities(w: Workspace): (T.Opportunity & { score: ScoreBreakdown })[] {
  return w.opportunities.map((o) => ({ ...o, score: scoreOpportunity(o, w.agents, w.settings.fees) })).sort((a, b) => b.score.total - a.score.total || b.score.raw - a.score.raw);
}

/** Revenue attributed to each agent across all reconciled projects (sums exactly to project net revenue). */
export function attribution(w: Workspace) {
  const out = new Map<string, number>();
  for (const p of w.projects) {
    const pays = w.payments.filter((x) => x.projectId === p.id && isCollected(x));
    const net = pays.reduce((a, x) => a + x.grossUsd - x.marketplaceFeeUsd - x.processingFeeUsd, 0);
    for (const [id, v] of Object.entries(attributeRevenue(net, w.tasks.filter((t) => t.projectId === p.id)))) out.set(id, Math.round(((out.get(id) ?? 0) + v) * 100) / 100);
  }
  return out;
}

export interface AgentCard {
  agent: T.Agent;
  dept: T.Department;
  state: T.AgentState;
  stateSimulated: boolean;
  currentTask?: T.Task;
  currentProject?: T.Project;
  rank: string;
  workstation: string;
  xp: number;
  nextLevelTasks: number | null;
  approved: number;
  assigned: number;
  failed: number;
  revisions: number;
  avgMinutes: number | null;
  quality: number | null;
  acceptance: number | null;
  revenue: number;
  apiCost: number;
  profit: number;
  todayApproved: number;
  workload: number;
  badges: string[];
  nextPromotion: string;
  toolUse: Record<string, number>;
  lastEvent?: T.AgentEvent;
}

export function agentCards(w: Workspace): AgentCard[] {
  const attr = attribution(w);
  const pendingAgents = new Set(w.approvals.filter((a) => a.status === "pending").map((a) => a.requestedBy));
  const today = periodStart("day").toISOString();
  return w.agents.map((a) => {
    const dept = w.departments.find((d) => d.id === a.department)!;
    const mine = w.tasks.filter((t) => t.agentId === a.id);
    const st = deriveAgentState(a, w.tasks, w.events, pendingAgents, dept.paused, w.settings.globalPause);
    const cur = st.taskId ? w.tasks.find((t) => t.id === st.taskId) : undefined;
    const reviews = w.reviews.filter((r) => mine.some((t) => t.id === r.taskId));
    const approved = mine.filter((t) => t.status === "approved");
    const durations = approved.filter((t) => t.startedAt && t.finishedAt).map((t) => (new Date(t.finishedAt!).getTime() - new Date(t.startedAt!).getTime()) / 60000);
    const deliveredProjects = new Set(w.projects.filter((p) => p.stage === "delivered" || p.stage === "paid").map((p) => p.id));
    const paidProjects = new Set(w.projects.filter((p) => p.stage === "paid").map((p) => p.id));
    const myDelivered = new Set(approved.filter((t) => deliveredProjects.has(t.projectId)).map((t) => t.projectId));
    const apiCost = Math.round(w.apiUsage.filter((u) => u.agentId === a.id && !u.simulated).reduce((s, u) => s + u.costUsd, 0) * 100) / 100;
    const revenue = attr.get(a.id) ?? 0;
    const q = qualityScore(reviews.map((r) => r.score));
    const info = levelInfo(a.level);
    const toolUse: Record<string, number> = { "grok.generate": w.apiUsage.filter((u) => u.agentId === a.id).length, "deliverables.write": w.deliverables.filter((d) => mine.some((t) => t.id === d.taskId)).length };
    return {
      agent: a, dept, state: st.state, stateSimulated: st.simulated, currentTask: cur, currentProject: cur ? w.projects.find((p) => p.id === cur.projectId) : undefined,
      rank: info.rank, workstation: info.workstation, xp: a.xp, nextLevelTasks: a.level < 10 ? levelInfo(a.level + 1).approvedTasks : null,
      approved: approved.length, assigned: mine.length, failed: mine.filter((t) => t.status === "failed" || t.status === "rejected").length,
      revisions: reviews.filter((r) => !r.passed).length, avgMinutes: durations.length ? Math.round((durations.reduce((x, y) => x + y, 0) / durations.length) * 10) / 10 : null,
      quality: q, acceptance: myDelivered.size ? [...myDelivered].filter((id) => paidProjects.has(id)).length / myDelivered.size : null,
      revenue, apiCost, profit: Math.round((revenue - apiCost) * 100) / 100, todayApproved: approved.filter((t) => (t.finishedAt ?? "") >= today).length,
      workload: mine.filter((t) => ["pending", "queued", "running"].includes(t.status)).length,
      badges: w.achievements.filter((b) => b.agentId === a.id).map((b) => b.badge), nextPromotion: nextPromotionRequirement(a.level, approved.length, q ?? 0), toolUse,
      lastEvent: w.events.filter((e) => e.agentId === a.id).sort((x, y) => y.at.localeCompare(x.at))[0],
    };
  });
}

export function commandCenter(w: Workspace) {
  const f = financeInput(w);
  const day = financeSummary(f, periodStart("day"));
  const week = financeSummary(f, periodStart("week"));
  const month = financeSummary(f, periodStart("month"));
  const life = financeSummary(f);
  const classes = revenueClasses(f);
  const cards = agentCards(w);
  const enabled = cards.filter((c) => c.agent.enabled);
  const busy = enabled.filter((c) => !["idle", "offline", "paused"].includes(c.state));
  const submitted = w.proposals.filter((p) => ["SUBMITTED", "INTERVIEW", "CONTRACTED", "IN_PRODUCTION", "QUALITY_REVIEW", "DELIVERY_APPROVAL", "DELIVERED", "PAYMENT_CONFIRMED"].includes(p.stage));
  const won = w.proposals.filter((p) => p.outcome === "won" || ["CONTRACTED", "PAYMENT_CONFIRMED"].includes(p.stage));
  const allReviews = w.reviews.map((r) => r.score);
  return {
    revenue: { day: day.gross, week: week.gross, month: month.gross, lifetime: life.gross },
    netProfit: life.netOperatingProfit,
    monthNet: month.netOperatingProfit,
    apiSpend: life.apiExpenses,
    apiToday: day.apiExpenses,
    marketplaceFees: life.marketplaceFees + life.processingFees,
    activeContracts: w.contracts.filter((c) => c.status === "active").length,
    pendingProposals: w.proposals.filter((p) => ["PROPOSAL_DRAFTED", "APPROVAL_REQUIRED"].includes(p.stage)).length,
    conversion: submitted.length ? won.length / submitted.length : null,
    completedProjects: w.projects.filter((p) => p.stage === "delivered" || p.stage === "paid").length,
    activeAgents: busy.length,
    idleAgents: enabled.length - busy.length,
    enabledAgents: enabled.length,
    utilization: enabled.length ? busy.length / enabled.length : 0,
    satisfaction: verifiedSatisfaction(w), // only verified client reviews (with evidence links) count
    qa: qualityScore(allReviews),
    pendingApprovals: w.approvals.filter((a) => a.status === "pending").length,
    classes,
    ...hqStatus(w),
  };
}

export function verifiedSatisfaction(w: Workspace): { avg: number; count: number } | null {
  const ratings = w.audit.filter((a) => a.action === "review.verified").map((a) => Number(/^(\d(?:\.\d)?)★/.exec(a.detail ?? "")?.[1])).filter((n) => n > 0);
  return ratings.length ? { avg: Math.round((ratings.reduce((x, y) => x + y, 0) / ratings.length) * 10) / 10, count: ratings.length } : null;
}

export const isSimulatedEnv =(w: Workspace) => w.env === "demo";
