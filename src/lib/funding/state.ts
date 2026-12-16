import "server-only";
// Everything the dashboard renders, in one read.
import { db } from "../db";
import type { AgentRun, Job } from "../types";
import { AGENTS } from "../agents/registry";
import { missingRequirements } from "../agents/runner";
import { getAgentConfigs, monthSpend } from "../services";
import { compareLeads } from "./engine";
import { gmailConfigured, GMAIL_ENV } from "./gmail";
import { getFundingSettings, listComms, listContacts, listDeals, listLeads, listSources, listTasks, listTransactions } from "./repo";
import { headerMetrics } from "./service";

export const FUNDING_AGENT_IDS = ["capital-scout", "lead-intel", "funding-qualifier", "funding-outreach", "funding-followup", "deal-closer", "funding-commander"];

export async function fundingState() {
  const [settings, leads, contacts, deals, comms, tasks, transactions, sources, metrics, runs, jobs, configs] = await Promise.all([
    getFundingSettings(),
    listLeads(),
    listContacts(),
    listDeals(),
    listComms(),
    listTasks(),
    listTransactions(),
    listSources(),
    headerMetrics(),
    db.list<AgentRun>("agent_runs"),
    db.list<Job>("jobs"),
    getAgentConfigs(),
  ]);
  const agents = await Promise.all(
    AGENTS.filter((a) => FUNDING_AGENT_IDS.includes(a.id)).map(async (a) => {
      const mine = runs.filter((r) => r.agentId === a.id).sort((x, y) => y.startedAt.localeCompare(x.startedAt));
      return {
        id: a.id,
        number: a.number,
        name: a.name,
        role: a.role,
        schedule: configs[a.id]?.schedule ?? null,
        paused: configs[a.id]?.paused ?? false,
        budgetUsd: configs[a.id]?.monthlyBudgetUsd ?? a.defaultBudgetUsd,
        spentUsd: await monthSpend(a.id),
        missing: missingRequirements(a.id),
        task: a.tasks[0].id,
        pending: jobs.filter((j) => j.agentId === a.id && (j.status === "pending" || j.status === "running")).length,
        failedJobs: jobs.filter((j) => j.agentId === a.id && j.status === "failed").length,
        last: mine[0] ? { status: mine[0].status, at: mine[0].finishedAt ?? mine[0].startedAt, error: mine[0].error, output: mine[0].output } : null,
      };
    }),
  );
  const missingIntegrations = [
    ...(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? [] : ["ANTHROPIC_API_KEY — agent research, drafting and deal prep"]),
    ...(gmailConfigured() ? [] : [`${GMAIL_ENV.join(", ")} — sending approved email and reading replies`]),
    ...(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? [] : ["SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY — durable database (using local file store)"]),
    ...(process.env.CRON_SECRET ? [] : ["CRON_SECRET — scheduled agent runs"]),
  ];
  return {
    settings,
    metrics,
    leads: leads.sort(compareLeads),
    contacts,
    deals,
    comms: comms.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    tasks,
    transactions,
    sources,
    agents,
    missingIntegrations,
    storage: db.driver,
  };
}
export type FundingState = Awaited<ReturnType<typeof fundingState>>;
