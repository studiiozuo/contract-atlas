import "server-only";
import { db, newId } from "./db";
import type { AgentConfig, AgentRun, CompanyProfile, Opportunity, ScoringProfile } from "./types";
import { DEFAULT_SCORING_PROFILE, scoreOpportunity, type ScoreResult } from "./engine/scoring";
import { AGENTS } from "./agents/registry";

interface AppSettings {
  id: "app";
  activeProfileId: string;
  aiMonthlyBudgetUsd: number;
}

export function blankProfile(): CompanyProfile {
  return {
    id: newId("co_"),
    name: "My Company",
    entityType: "LLC",
    location: "",
    industries: [],
    naicsCodes: [],
    productsServices: "",
    capabilities: [],
    availableCash: 50000,
    maxWorkingCapital: 40000,
    employees: 1,
    supplierRelationships: [],
    serviceArea: ["NATIONWIDE"],
    designations: [],
    certifications: [],
    samRegistered: { name: "SAM.gov registration", verified: false },
    insurance: { generalLiability: 0, professionalLiability: 0, verified: false },
    bondingCapacity: 0,
    pastPerformance: [],
    productionCapacity: "",
    preferences: { minContractValue: 5000, maxContractValue: 2_000_000, preferredBuyerTypes: ["defense", "federal"], excludeKeywords: [] },
    updatedAt: new Date().toISOString(),
  };
}

export async function getSettings(): Promise<AppSettings> {
  const s = await db.get<AppSettings>("settings", "app");
  if (s) return s;
  const profile = blankProfile();
  await db.upsert("company_profiles", profile);
  await db.upsert("scoring_profiles", DEFAULT_SCORING_PROFILE);
  const settings: AppSettings = { id: "app", activeProfileId: profile.id, aiMonthlyBudgetUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? 300) };
  await db.upsert("settings", settings);
  return settings;
}

export async function saveSettings(patch: Partial<AppSettings>) {
  const s = await getSettings();
  return db.upsert("settings", { ...s, ...patch, id: "app" as const });
}

export async function getActiveProfile(): Promise<CompanyProfile> {
  const s = await getSettings();
  const p = await db.get<CompanyProfile>("company_profiles", s.activeProfileId);
  if (p) return p;
  const fresh = blankProfile();
  await db.upsert("company_profiles", fresh);
  await saveSettings({ activeProfileId: fresh.id });
  return fresh;
}

export async function getScoringProfile(profile?: CompanyProfile): Promise<ScoringProfile> {
  const p = profile ?? (await getActiveProfile());
  const id = p.scoringProfileId ?? "default";
  return (await db.get<ScoringProfile>("scoring_profiles", id)) ?? DEFAULT_SCORING_PROFILE;
}

export interface ScoredOpportunity {
  opp: Opportunity;
  score: ScoreResult;
}

export async function listScored(filter?: (o: Opportunity) => boolean): Promise<ScoredOpportunity[]> {
  const profile = await getActiveProfile();
  const scoring = await getScoringProfile(profile);
  const now = new Date();
  const opps = await db.list<Opportunity>("opportunities");
  return opps
    // Government contracts only (DoD and federal); leads of other types saved earlier are hidden.
    .filter((o) => o.buyerType === "defense" || o.buyerType === "federal")
    .filter((o) => (filter ? filter(o) : true))
    .map((opp) => ({ opp, score: scoreOpportunity(opp, profile, scoring, now) }))
    .sort((a, b) => b.score.total - a.score.total);
}

export async function getScored(id: string): Promise<ScoredOpportunity | null> {
  const opp = await db.get<Opportunity>("opportunities", id);
  if (!opp) return null;
  const profile = await getActiveProfile();
  return { opp, score: scoreOpportunity(opp, profile, await getScoringProfile(profile)) };
}

export async function saveOpportunity(opp: Opportunity, actor: string, action: string, detail?: string) {
  opp.audit = [...(opp.audit ?? []), { at: new Date().toISOString(), actor, action, detail }].slice(-200);
  return db.upsert("opportunities", opp);
}

export async function getAgentConfigs(): Promise<Record<string, AgentConfig>> {
  const stored = await db.list<AgentConfig>("agent_configs");
  const map: Record<string, AgentConfig> = {};
  for (const a of AGENTS) {
    map[a.id] = stored.find((s) => s.id === a.id) ?? {
      id: a.id,
      enabled: true,
      paused: false,
      monthlyBudgetUsd: a.defaultBudgetUsd,
      schedule: a.defaultSchedule,
      priorities: [],
      updatedAt: new Date(0).toISOString(),
    };
  }
  return map;
}

export async function monthSpend(agentId?: string): Promise<number> {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const runs = await db.list<AgentRun>("agent_runs");
  return runs.filter((r) => (!agentId || r.agentId === agentId) && new Date(r.startedAt) >= start).reduce((a, r) => a + r.costUsd, 0);
}

export function integrationStatus() {
  return {
    database: process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "local",
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
    samGov: Boolean(process.env.SAM_GOV_API_KEY),
    usaspending: process.env.USASPENDING_DISABLED !== "1",
    voyage: Boolean(process.env.VOYAGE_API_KEY),
    cronSecret: Boolean(process.env.CRON_SECRET),
  };
}
