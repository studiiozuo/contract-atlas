// Career progression, XP rules, achievements, headquarters levels and hiring unlocks.
// Pure functions — unit tested in tests/pw-engine.test.ts.
import type { Agent, AgentAchievement, Task, TaskKind, XpReason, XpTransaction } from "./types";

export const LEVELS = [
  { level: 1, rank: "Intern", approvedTasks: 0, minQuality: 0, workstation: "Basic workstation" },
  { level: 2, rank: "Associate", approvedTasks: 5, minQuality: 70, workstation: "Dual-monitor workstation" },
  { level: 3, rank: "Specialist", approvedTasks: 15, minQuality: 75, workstation: "Advanced workstation" },
  { level: 4, rank: "Senior Specialist", approvedTasks: 30, minQuality: 80, workstation: "Private office" },
  { level: 5, rank: "Manager", approvedTasks: 60, minQuality: 80, workstation: "Team supervision area" },
  { level: 6, rank: "Director", approvedTasks: 100, minQuality: 85, workstation: "Department command center" },
  { level: 7, rank: "Executive", approvedTasks: 250, minQuality: 85, workstation: "Executive office" },
  { level: 8, rank: "Vice President", approvedTasks: 500, minQuality: 90, workstation: "Dedicated division" },
  { level: 9, rank: "President", approvedTasks: 1000, minQuality: 90, workstation: "Multi-department headquarters" },
  { level: 10, rank: "Elite Agent", approvedTasks: 2500, minQuality: 92, workstation: "Advanced executive environment" },
] as const;
export const levelInfo = (level: number) => LEVELS[Math.max(1, Math.min(10, level)) - 1];

/**
 * Highest level the agent qualifies for. Requires the approved-task count AND the quality threshold,
 * and no unresolved critical compliance violation (which freezes promotion at the current level).
 * Rank is cosmetic + recognition: it NEVER grants permissions or spending authority (see policy.ts).
 */
export function eligibleLevel(input: { approvedTasks: number; qualityScore: number; unresolvedCriticalViolations: number; currentLevel: number }): number {
  if (input.unresolvedCriticalViolations > 0) return input.currentLevel;
  let lvl = 1;
  for (const L of LEVELS) if (input.approvedTasks >= L.approvedTasks && (L.level === 1 || input.qualityScore >= L.minQuality)) lvl = L.level;
  // Levels are never lost automatically; demotion is a human decision.
  return Math.max(lvl, input.currentLevel);
}

export function nextPromotionRequirement(level: number, approvedTasks: number, quality: number): string {
  if (level >= 10) return "Maximum rank reached";
  const n = LEVELS[level];
  const parts = [];
  if (approvedTasks < n.approvedTasks) parts.push(`${n.approvedTasks - approvedTasks} more approved tasks`);
  if (quality < n.minQuality) parts.push(`quality ≥ ${n.minQuality} (now ${Math.round(quality)})`);
  return parts.length ? `${n.rank}: ${parts.join(" and ")}` : `${n.rank}: eligible — pending verification`;
}

export const XP_RULES: Record<XpReason, number> = {
  approved_research: 10,
  approved_data: 15,
  approved_design: 25,
  approved_development: 50,
  approved_automation: 100,
  approved_task: 10,
  qa_passed: 25,
  client_acceptance: 50,
  on_time_delivery: 25,
  profitable_project: 50,
  five_star_review: 100,
  quality_failure: -20,
  deadline_failure: -25,
  budget_overrun: -30,
  duplicate_deliverable: -15,
  compliance_violation: -100,
};

export function approvalXpReason(kind: TaskKind): XpReason {
  switch (kind) {
    case "research": return "approved_research";
    case "data": return "approved_data";
    case "design": return "approved_design";
    case "development": return "approved_development";
    case "automation": return "approved_automation";
    default: return "approved_task";
  }
}

/** Idempotent XP award: returns the transaction to append, or null if this verified event was already rewarded. */
export function xpAward(ledger: Pick<XpTransaction, "idempotencyKey">[], agentId: string, reason: XpReason, entityId: string, at: string, id: string): XpTransaction | null {
  const idempotencyKey = `${reason}:${entityId}:${agentId}`;
  if (ledger.some((t) => t.idempotencyKey === idempotencyKey)) return null;
  return { id, agentId, amount: XP_RULES[reason], reason, idempotencyKey, entityId, at };
}

export const xpTotal = (ledger: XpTransaction[], agentId: string) => ledger.filter((t) => t.agentId === agentId).reduce((a, t) => a + t.amount, 0);

// ---------------------------------------------------------------- achievements
export const BADGES: Record<string, { label: string; description: string; scope: "company" | "agent" }> = {
  first_contract: { label: "First Contract", description: "First signed contract or paid order", scope: "company" },
  first_100: { label: "First $100", description: "$100 verified collected revenue", scope: "company" },
  first_1000: { label: "First $1,000", description: "$1,000 verified collected revenue", scope: "company" },
  perfect_delivery: { label: "Perfect Delivery", description: "Project delivered with zero revisions and QA ≥ 95", scope: "agent" },
  design_specialist: { label: "Design Specialist", description: "10 approved design tasks", scope: "agent" },
  automation_expert: { label: "Automation Expert", description: "5 approved automation projects", scope: "agent" },
  revenue_champion: { label: "Revenue Champion", description: "Highest attributed revenue (min $500)", scope: "agent" },
  quality_champion: { label: "Quality Champion", description: "Quality ≥ 95 over 10+ reviewed tasks", scope: "agent" },
  projects_100: { label: "100 Projects Completed", description: "100 delivered projects", scope: "company" },
  zero_revision_streak: { label: "Zero Revision Streak", description: "5 consecutive tasks approved first time", scope: "agent" },
  department_mvp: { label: "Department MVP", description: "Most XP in department this month (min 100 XP)", scope: "agent" },
  agent_of_month: { label: "Agent of the Month", description: "Most XP company-wide this month (min 200 XP)", scope: "agent" },
};

export interface AgentStats { agentId: string; department: string; approvedByKind: Partial<Record<TaskKind, number>>; approvedTotal: number; qualityScore: number; reviewedTasks: number; firstPassStreak: number; revenueUsd: number; monthXp: number }

/** Returns badge keys newly earned (not already held). Company-wide badges use agentId null. */
export function evaluateAchievements(
  held: Pick<AgentAchievement, "agentId" | "badge">[],
  company: { collectedUsd: number; contracts: number; deliveredProjects: number; perfectDeliveries: { agentId: string; projectId: string }[] },
  stats: AgentStats[],
): { agentId: string | null; badge: string; entityId?: string }[] {
  const has = (agentId: string | null, badge: string) => held.some((h) => h.agentId === agentId && h.badge === badge);
  const out: { agentId: string | null; badge: string; entityId?: string }[] = [];
  const add = (agentId: string | null, badge: string, entityId?: string) => {
    if (!has(agentId, badge) && !out.some((o) => o.agentId === agentId && o.badge === badge)) out.push({ agentId, badge, entityId });
  };
  if (company.contracts >= 1) add(null, "first_contract");
  if (company.collectedUsd >= 100) add(null, "first_100");
  if (company.collectedUsd >= 1000) add(null, "first_1000");
  if (company.deliveredProjects >= 100) add(null, "projects_100");
  for (const p of company.perfectDeliveries) add(p.agentId, "perfect_delivery", p.projectId);
  for (const s of stats) {
    if ((s.approvedByKind.design ?? 0) >= 10) add(s.agentId, "design_specialist");
    if ((s.approvedByKind.automation ?? 0) >= 5) add(s.agentId, "automation_expert");
    if (s.reviewedTasks >= 10 && s.qualityScore >= 95) add(s.agentId, "quality_champion");
    if (s.firstPassStreak >= 5) add(s.agentId, "zero_revision_streak");
  }
  const topRev = [...stats].sort((a, b) => b.revenueUsd - a.revenueUsd)[0];
  if (topRev && topRev.revenueUsd >= 500) add(topRev.agentId, "revenue_champion");
  const topXp = [...stats].sort((a, b) => b.monthXp - a.monthXp)[0];
  if (topXp && topXp.monthXp >= 200) add(topXp.agentId, "agent_of_month");
  const depts = new Set(stats.map((s) => s.department));
  for (const d of depts) {
    const top = stats.filter((s) => s.department === d).sort((a, b) => b.monthXp - a.monthXp)[0];
    if (top && top.monthXp >= 100) add(top.agentId, "department_mvp");
  }
  return out;
}

// ---------------------------------------------------------------- headquarters
export const HQ_LEVELS = [
  { level: 1, name: "The Garage", milestoneUsd: 0, features: ["Small startup office", "Basic computers", "Shared agent workstations"] },
  { level: 2, name: "Creative Studio", milestoneUsd: 500, features: ["Dedicated sales and creative departments", "Upgraded desks", "Improved office lighting"] },
  { level: 3, name: "Digital Agency", milestoneUsd: 2500, features: ["Development laboratory", "Conference room", "Dedicated production areas"] },
  { level: 4, name: "Corporate Office", milestoneUsd: 10_000, features: ["Private executive offices", "Separate departments", "Advanced production stations"] },
  { level: 5, name: "Technology Headquarters", milestoneUsd: 25_000, features: ["Multiple floors", "Server room", "Research laboratory", "Advanced command center"] },
  { level: 6, name: "Enterprise Tower", milestoneUsd: 100_000, features: ["Multi-floor corporate tower", "Dedicated AI divisions", "Expanded operations center"] },
  { level: 7, name: "Global Headquarters", milestoneUsd: 1_000_000, features: ["Futuristic technology campus", "Multiple virtual buildings", "Executive penthouse", "Global operations center"] },
] as const;

/** HQ level from verified cumulative collected revenue, net of refunds. */
export function hqLevelFor(verifiedNetCollectedUsd: number) {
  let cur: (typeof HQ_LEVELS)[number] = HQ_LEVELS[0];
  for (const l of HQ_LEVELS) if (verifiedNetCollectedUsd >= l.milestoneUsd) cur = l;
  const next = HQ_LEVELS.find((l) => l.milestoneUsd > verifiedNetCollectedUsd) ?? null;
  return { ...cur, next, progress: next ? (verifiedNetCollectedUsd - cur.milestoneUsd) / (next.milestoneUsd - cur.milestoneUsd) : 1 };
}

// ---------------------------------------------------------------- hiring
export const HIRING_MILESTONES = [
  { atUsd: 0, slots: 8, unlock: "Eight core agents" },
  { atUsd: 500, slots: 11, unlock: "Three additional agent slots" },
  { atUsd: 2500, slots: 16, unlock: "Five additional agent slots" },
  { atUsd: 10_000, slots: 20, unlock: "Specialist production division" },
  { atUsd: 25_000, slots: 23, unlock: "Department supervisor slots" },
  { atUsd: 100_000, slots: 40, unlock: "Enterprise expansion capabilities" },
] as const;

export function agentSlots(verifiedNetCollectedUsd: number) {
  let slots = 8;
  for (const m of HIRING_MILESTONES) if (verifiedNetCollectedUsd >= m.atUsd) slots = m.slots;
  const next = HIRING_MILESTONES.find((m) => m.atUsd > verifiedNetCollectedUsd) ?? null;
  return { slots, next };
}

/** Projected monthly operating cost of an agent, from its daily token budget at the configured price. */
export function projectedMonthlyCost(agent: Pick<Agent, "budget">, pricePerMTokUsd: number, expectedUtilization = 0.35) {
  return Math.round(agent.budget.dailyTokenBudget * expectedUtilization * 30 * (pricePerMTokUsd / 1_000_000) * 100) / 100;
}

/** Workstation tier label for HQ rendering. */
export const workstationFor = (level: number) => levelInfo(level).workstation;

/** Agent quality score: mean QA score of reviewed tasks (0–100); 0 reviews → null. */
export function qualityScore(scores: number[]): number | null {
  if (!scores.length) return null;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
}

export function firstPassStreak(tasksNewestFirst: Pick<Task, "status" | "attempts">[]) {
  let n = 0;
  for (const t of tasksNewestFirst) {
    if (t.status === "approved" && t.attempts <= 1) n++;
    else if (t.status === "approved" || t.status === "rejected") break;
  }
  return n;
}
