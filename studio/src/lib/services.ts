import "server-only";
import { db, newId, nowIso } from "./db";
import { defaultSettings, DEFAULT_INDUSTRIES } from "./defaults";
import type { Activity, AgentConfig, ApiUsage, IndustryRow, PipelineEntry, PipelineStage, Settings, Company } from "./types";
import { AGENTS } from "./agents/registry";
import { broadcastChange } from "./integrations/realtime";

export async function getSettings(): Promise<Settings> {
  const s = await db.get<Settings>("system_settings", "settings");
  const d = defaultSettings();
  if (!s) return d;
  return { ...d, ...s, dailyTargets: { ...d.dailyTargets, ...s.dailyTargets }, discovery: { ...d.discovery, ...s.discovery }, packages: s.packages?.length ? s.packages : d.packages };
}
export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const s = { ...(await getSettings()), ...patch, id: "settings" as const, updatedAt: nowIso() };
  await db.upsert("system_settings", s);
  return s;
}

export async function getIndustries(): Promise<IndustryRow[]> {
  const rows = await db.list<IndustryRow>("industries");
  if (rows.length) return rows;
  const seeded = DEFAULT_INDUSTRIES.map((r) => ({ ...r, id: r.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") }));
  await db.upsertMany("industries", seeded);
  return seeded;
}

export async function getAgentConfigs(): Promise<Record<string, AgentConfig>> {
  const rows = await db.list<AgentConfig>("agent_configs");
  const out: Record<string, AgentConfig> = {};
  for (const a of AGENTS) {
    const r = rows.find((x) => x.id === a.id);
    out[a.id] = { id: a.id, enabled: true, paused: false, schedule: a.defaultSchedule, monthlyBudgetUsd: a.defaultBudgetUsd, dailyRunLimit: a.defaultDailyRuns, batchSize: a.defaultBatch, ...r };
  }
  return out;
}

// ------------------------------------------------------------------ activity feed
export async function activity(kind: Activity["kind"], message: string, extra: { companyId?: string; agentId?: string } = {}) {
  const a: Activity = { id: `${Date.now().toString(36)}${newId().slice(0, 6)}`, at: nowIso(), kind, message, ...extra };
  await db.upsert("activity_log", a);
  void broadcastChange(kind);
  return a;
}
export async function recentActivity(limit = 40): Promise<Activity[]> {
  return (await db.list<Activity>("activity_log")).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

// ------------------------------------------------------------------ spend & usage
const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
export async function recordUsage(u: Omit<ApiUsage, "id" | "at">) {
  const row: ApiUsage = { ...u, id: newId("use_"), at: nowIso() };
  await db.upsert("api_usage", row);
  return row;
}
export async function spend(opts: { agentId?: string; month?: string; day?: string } = {}) {
  const rows = await db.list<ApiUsage>("api_usage");
  const month = opts.month ?? monthKey();
  return rows
    .filter((r) => (opts.day ? r.at.startsWith(opts.day) : r.at.startsWith(month)) && (!opts.agentId || r.agentId === opts.agentId))
    .reduce((s, r) => s + r.costUsd, 0);
}
export async function paidCallsToday(): Promise<number> {
  const day = new Date().toISOString().slice(0, 10);
  return (await db.list<ApiUsage>("api_usage")).filter((r) => r.at.startsWith(day) && !r.cached && r.costUsd > 0).length;
}

export class BudgetError extends Error {}
/**
 * Gate every paid call. Throws BudgetError when the global monthly budget, the agent's budget or the
 * daily paid-call limit is reached, so optional paid work is suspended automatically.
 */
export async function assertBudget(agentId: string | undefined, estimateUsd = 0.02) {
  const [settings, configs, total, calls] = await Promise.all([getSettings(), getAgentConfigs(), spend(), paidCallsToday()]);
  if (settings.suspendOptionalWhenOverBudget && total + estimateUsd > settings.monthlyBudgetUsd)
    throw new BudgetError(`Monthly budget reached ($${total.toFixed(2)} of $${settings.monthlyBudgetUsd}). Paid tasks suspended.`);
  if (calls >= settings.dailyPaidCallLimit) throw new BudgetError(`Daily paid-call limit reached (${calls}/${settings.dailyPaidCallLimit}).`);
  if (agentId) {
    const a = await spend({ agentId });
    const cap = configs[agentId]?.monthlyBudgetUsd ?? 0;
    if (a + estimateUsd > cap) throw new BudgetError(`Agent budget reached ($${a.toFixed(2)} of $${cap}).`);
  }
}

// ------------------------------------------------------------------ pipeline
export async function setStage(companyId: string, stage: PipelineStage, opts: { onlyForward?: boolean } = {}) {
  const company = await db.get<Company>("companies", companyId);
  if (!company) throw new Error("Company not found");
  const { PIPELINE_STAGES } = await import("./types");
  if (opts.onlyForward && company.stage !== "closed_lost" && PIPELINE_STAGES.indexOf(stage) <= PIPELINE_STAGES.indexOf(company.stage)) return company;
  const entry = (await db.get<PipelineEntry>("sales_pipeline", companyId)) ?? {
    id: companyId, companyId, stage: company.stage, valueUsd: company.estimatedValueUsd ?? 0, history: [], updatedAt: nowIso(), demo: company.demo,
  };
  if (entry.stage === stage && company.stage === stage) return company;
  entry.stage = stage;
  entry.valueUsd = company.estimatedValueUsd ?? entry.valueUsd;
  entry.history.push({ stage, at: nowIso() });
  entry.updatedAt = nowIso();
  const next = { ...company, stage, updatedAt: nowIso() };
  await db.upsert("companies", next);
  await db.upsert("sales_pipeline", entry);
  await activity("crm", `${company.name} → ${stage.replace(/_/g, " ")}`, { companyId });
  return next;
}
