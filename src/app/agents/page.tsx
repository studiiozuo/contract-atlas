import { db } from "@/lib/db";
import { AGENTS } from "@/lib/agents/registry";
import { missingRequirements } from "@/lib/agents/runner";
import { getAgentConfigs, getSettings, monthSpend } from "@/lib/services";
import type { AgentRun, AgentStatus, Approval, Finding, Job, Opportunity } from "@/lib/types";
import { AgentCenter, type AgentView } from "@/components/agent-center";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const [runs, findings, approvals, configs, jobs, opps, settings, totalSpend] = await Promise.all([
    db.list<AgentRun>("agent_runs"),
    db.list<Finding>("findings"),
    db.list<Approval>("approvals"),
    getAgentConfigs(),
    db.list<Job>("jobs"),
    db.list<Opportunity>("opportunities"),
    getSettings(),
    monthSpend(),
  ]);
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const views: AgentView[] = AGENTS.map((def) => {
    const mine = runs.filter((r) => r.agentId === def.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const cfg = configs[def.id];
    const missing = missingRequirements(def.id);
    const running = mine.find((r) => r.status === "running" && Date.now() - new Date(r.startedAt).getTime() < 15 * 60_000);
    const last = mine[0];
    const pendingApprovals = approvals.filter((a) => a.agentId === def.id && a.status === "pending").length;
    let status: AgentStatus;
    if (cfg.paused || !cfg.enabled) status = "paused";
    else if (missing.length) status = "offline";
    else if (running) status = ["federal-scout", "defense-scout", "state-scout", "municipal-scout", "corporate-scout", "award-intel", "subcontract-intel", "market-forecast", "supplier-intel"].includes(def.id) ? "researching" : "analyzing";
    else if (pendingApprovals) status = "awaiting_approval";
    else if (last?.status === "failed") status = "error";
    else if (last && last.status === "succeeded" && Date.now() - new Date(last.finishedAt ?? last.startedAt).getTime() < 86_400_000) status = "completed";
    else status = "active";
    const finished = mine.filter((r) => r.status === "succeeded" || r.status === "failed" || r.status === "awaiting_approval");
    const month = mine.filter((r) => new Date(r.startedAt) >= monthStart);
    return {
      def,
      config: cfg,
      status,
      missing,
      currentTask: running?.task,
      completed: mine.filter((r) => r.status === "succeeded" || r.status === "awaiting_approval").length,
      findings: findings.filter((f) => f.agentId === def.id).length,
      costMonth: month.reduce((a, r) => a + r.costUsd, 0),
      tokensMonth: month.reduce((a, r) => a + r.inputTokens + r.outputTokens, 0),
      errorRate: finished.length ? mine.filter((r) => r.status === "failed").length / finished.length : 0,
      lastActive: last?.startedAt,
      recentRuns: mine.slice(0, 6),
      queued: jobs.filter((j) => j.agentId === def.id && (j.status === "pending" || j.status === "running")).length,
    };
  });
  const opportunities = opps
    .filter((o) => o.status !== "closed")
    .map((o) => ({ id: o.id, title: o.title }))
    .slice(0, 300);
  return (
    <div>
      <PageHeader title="AI Agent Center" sub={`18 specialised agents · AI spend this month $${totalSpend.toFixed(2)} of $${settings.aiMonthlyBudgetUsd} global budget. Status reflects real backend execution only.`} />
      <AgentCenter
        agents={views}
        approvals={approvals.filter((a) => a.status === "pending").sort((a, b) => b.createdAt.localeCompare(a.createdAt))}
        findings={findings.filter((f) => !f.reviewed).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40)}
        opportunities={opportunities}
        queue={jobs.filter((j) => j.status === "pending" || j.status === "running" || j.status === "failed").sort((a, b) => a.runAfter.localeCompare(b.runAfter)).slice(0, 30)}
      />
    </div>
  );
}
