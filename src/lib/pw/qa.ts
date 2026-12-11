// Automated quality checks, agent assignment and live-state derivation. Pure functions.
import type { Agent, AgentEvent, AgentState, Department, Task, TaskKind } from "./types";

export interface AutoCheck { check: string; passed: boolean; detail: string }

const FABRICATION = [
  /\b(our|my)\s+(past|previous)\s+clients?\s+(include|such as)\b/i,
  /\b\d{2,3}\+?\s+(happy|satisfied)\s+clients\b/i,
  /\bas\s+seen\s+(on|in)\b/i,
  /\b(award[-\s]winning|ranked\s+#?1)\b/i,
  /"[^"]{10,}"\s*[—-]\s*[A-Z][a-z]+\s+[A-Z][a-z]+,?\s+(CEO|Founder|Owner)/,
];

/** Deterministic checks run before the QA agent's review. Any failure → revision. */
export function automatedChecks(task: Pick<Task, "kind" | "title">, output: string, requirements: string[], previousHashes: string[] = []): AutoCheck[] {
  const text = output ?? "";
  const words = text.split(/\s+/).filter(Boolean).length;
  const minWords: Record<TaskKind, number> = { research: 150, data: 40, design: 80, development: 60, automation: 80, copy: 80, sales: 60, qa: 20, delivery: 40, planning: 40, compliance: 20, finance: 20 };
  const reqTerms = requirements.flatMap((r) => r.toLowerCase().match(/[a-z][a-z0-9-]{4,}/g) ?? []);
  const uniqTerms = [...new Set(reqTerms)].slice(0, 30);
  const covered = uniqTerms.filter((t) => text.toLowerCase().includes(t));
  const coverage = uniqTerms.length ? covered.length / uniqTerms.length : 1;
  const hash = contentHash(text);
  const checks: AutoCheck[] = [
    { check: "Non-empty deliverable", passed: words > 0, detail: `${words} words` },
    { check: "Minimum substance", passed: words >= minWords[task.kind], detail: `${words}/${minWords[task.kind]} words for ${task.kind}` },
    { check: "Requirement coverage", passed: coverage >= 0.35, detail: `${Math.round(coverage * 100)}% of requirement terms addressed` },
    { check: "No fabricated credentials or testimonials", passed: !FABRICATION.some((re) => re.test(text)), detail: FABRICATION.some((re) => re.test(text)) ? "Possible fabricated claim detected" : "None detected" },
    { check: "No unresolved placeholders", passed: !/\b(lorem ipsum|TODO|TBD)\b/i.test(text), detail: /\b(lorem ipsum|TODO|TBD)\b/i.test(text) ? "Placeholder text present" : "Clean" },
    { check: "Not a duplicate deliverable", passed: !previousHashes.includes(hash), detail: previousHashes.includes(hash) ? "Identical to an earlier deliverable" : "Unique" },
  ];
  if (task.kind === "development") checks.push({ check: "Contains code", passed: /```|<\w+[\s>]|function\s|const\s|=>/.test(text), detail: "Looks for code blocks or source" });
  if (task.kind === "research") checks.push({ check: "Sources cited or marked unverified", passed: /https?:\/\/|\[unverified\]|source:/i.test(text), detail: "Research must cite sources" });
  return checks;
}

export function qaScore(checks: AutoCheck[], reviewerScore?: number): number {
  const auto = (checks.filter((c) => c.passed).length / Math.max(1, checks.length)) * 100;
  return Math.round(reviewerScore === undefined ? auto : auto * 0.4 + reviewerScore * 0.6);
}

/** FNV-1a 32-bit — stable, dependency-free content hash for duplicate detection. */
export function contentHash(s: string): string {
  let h = 0x811c9dc5;
  const norm = s.replace(/\s+/g, " ").trim().toLowerCase();
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

// ---------------------------------------------------------------- assignment (COO logic)
const KIND_DEPT: Record<TaskKind, Department["id"]> = {
  research: "intelligence", data: "engineering", design: "creative", development: "engineering", automation: "engineering", copy: "creative",
  sales: "sales", qa: "quality", delivery: "quality", planning: "executive", compliance: "executive", finance: "executive",
};

/** Choose the enabled, unpaused agent with the skill and the lightest workload; fall back to department, then COO. */
export function chooseAgent(kind: TaskKind, agents: Agent[], openTasks: Pick<Task, "agentId" | "status">[], departments: Pick<Department, "id" | "paused">[]): { agentId: string | null; reason: string } {
  const pausedDept = new Set(departments.filter((d) => d.paused).map((d) => d.id));
  const avail = agents.filter((a) => a.enabled && !a.paused && !pausedDept.has(a.department));
  const load = (id: string) => openTasks.filter((t) => t.agentId === id && ["pending", "queued", "running"].includes(t.status)).length;
  const pick = (pool: Agent[]) => [...pool].sort((a, b) => load(a.id) - load(b.id) || b.level - a.level || a.id.localeCompare(b.id))[0];
  const skilled = avail.filter((a) => a.skills.includes(kind));
  if (skilled.length) { const a = pick(skilled); return { agentId: a.id, reason: `Skill match (${kind}), workload ${load(a.id)}` }; }
  const dept = avail.filter((a) => a.department === KIND_DEPT[kind] && a.skills.some((s) => s !== "planning"));
  if (dept.length) { const a = pick(dept); return { agentId: a.id, reason: `Department fallback (${KIND_DEPT[kind]})` }; }
  return { agentId: null, reason: `Capacity gap: no active agent can perform ${kind} — activate a specialist in Agent Workforce` };
}

// ---------------------------------------------------------------- live state for the HQ
const KIND_STATE: Partial<Record<TaskKind, AgentState>> = { research: "researching", data: "developing", design: "designing", development: "developing", automation: "developing", copy: "designing", qa: "quality_review", delivery: "quality_review", sales: "researching", planning: "researching", compliance: "researching", finance: "researching" };
export const stateForKind = (k: TaskKind): AgentState => KIND_STATE[k] ?? "researching";

/** Derive an agent's current state from real backend data. No data → idle. Completed shows for 10 minutes. */
export function deriveAgentState(agent: Pick<Agent, "id" | "enabled" | "paused" | "department">, tasks: Task[], events: AgentEvent[], pendingApprovalAgents: Set<string>, deptPaused: boolean, globalPause: boolean, now = Date.now()): { state: AgentState; taskId?: string; simulated: boolean } {
  if (!agent.enabled) return { state: "offline", simulated: false };
  if (agent.paused || deptPaused || globalPause) return { state: "paused", simulated: false };
  const running = tasks.find((t) => t.agentId === agent.id && t.status === "running");
  if (running) {
    const last = events.filter((e) => e.agentId === agent.id && e.taskId === running.id).sort((a, b) => b.at.localeCompare(a.at))[0];
    return { state: last?.state === "collaborating" ? "collaborating" : stateForKind(running.kind), taskId: running.id, simulated: !!last?.simulated };
  }
  const recent = events.filter((e) => e.agentId === agent.id).sort((a, b) => b.at.localeCompare(a.at))[0];
  if (recent?.type === "task_failed" && now - new Date(recent.at).getTime() < 3_600_000) return { state: "error", taskId: recent.taskId, simulated: recent.simulated };
  if (pendingApprovalAgents.has(agent.id)) return { state: "waiting_approval", simulated: false };
  if (recent?.type === "task_completed" && now - new Date(recent.at).getTime() < 600_000) return { state: "completed", taskId: recent.taskId, simulated: recent.simulated };
  return { state: "idle", simulated: false };
}
