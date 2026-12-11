// Security & control policy. Pure functions — every API route and the executor go through these.
import { TOOL_REGISTRY } from "./roster";
import type { Agent, ApprovalKind, Department, OperatingMode, Role, SystemSettings, TaskKind } from "./types";

export const DEFAULT_SETTINGS: SystemSettings = {
  id: "settings",
  mode: "supervised",
  globalPause: false,
  dailyApiCapUsd: 5,
  apiCapOverrides: {},
  revenueTargetDaily: 100,
  // Fee assumptions — verify against each marketplace's current terms before going live.
  fees: { fiverrPct: 0.2, upworkPct: 0.1, upworkConnectUsd: 0.15, stripePct: 0.029, stripeFixedUsd: 0.3 },
  humanReviewCapacityPerWeek: 10,
  portfolio: [],
  qualifications: [],
  automationScopes: [],
  liveEnabled: false,
  maxRevisions: 2,
};

// ---------------------------------------------------------------- external actions & approvals
export type ExternalAction =
  | "submit_proposal"
  | "accept_contract"
  | "send_client_message"
  | "deliver_final"
  | "purchase"
  | "paid_api_over_cap"
  | "deploy_customer"
  | "access_confidential"
  | "change_permissions"
  | "activate_agent";

export const ACTION_APPROVAL: Record<ExternalAction, ApprovalKind> = {
  submit_proposal: "proposal_submission",
  accept_contract: "contract_acceptance",
  send_client_message: "client_message",
  deliver_final: "final_delivery",
  purchase: "purchase",
  paid_api_over_cap: "api_overage",
  deploy_customer: "customer_deployment",
  access_confidential: "confidential_access",
  change_permissions: "permission_change",
  activate_agent: "agent_activation",
};

/** Actions that can NEVER be automated, regardless of mode or integration scope. */
const ALWAYS_HUMAN: ExternalAction[] = ["purchase", "paid_api_over_cap", "change_permissions", "activate_agent", "access_confidential", "accept_contract"];

export interface ActionDecision { allowed: boolean; requiresApproval: boolean; reason: string }

/**
 * Decide how an external action is handled.
 * - Observation: no external actions at all (recommendations only).
 * - Supervised (default): every external action requires human approval.
 * - Authorized automation: only actions whose scope the operator explicitly enabled, on an integration that
 *   officially supports it, may run without approval. Everything else still requires approval.
 */
export function decideExternalAction(action: ExternalAction, ctx: { mode: OperatingMode; globalPause: boolean; automationScopes: string[]; integrationSupports: boolean; marketplace?: string }): ActionDecision {
  if (ctx.globalPause) return { allowed: false, requiresApproval: false, reason: "Global workforce pause is active" };
  if (ctx.mode === "observation") return { allowed: false, requiresApproval: false, reason: "Observation mode: agents recommend only, no external actions" };
  if (ALWAYS_HUMAN.includes(action)) return { allowed: true, requiresApproval: true, reason: "Always requires human approval" };
  if (ctx.mode === "authorized") {
    const scope = `${ctx.marketplace ?? "any"}:${action}`;
    if (ctx.integrationSupports && (ctx.automationScopes.includes(scope) || ctx.automationScopes.includes(`any:${action}`)))
      return { allowed: true, requiresApproval: false, reason: `Authorized automation scope ${scope}` };
    return { allowed: true, requiresApproval: true, reason: ctx.integrationSupports ? `Scope ${scope} not enabled by operator` : "No authorized integration supports this action — manual approval workflow" };
  }
  return { allowed: true, requiresApproval: true, reason: "Supervised mode: external actions require approval" };
}

/** Which internal task kinds may execute in each mode. */
export function canExecuteInternal(kind: TaskKind, mode: OperatingMode): boolean {
  if (mode === "observation") return ["research", "planning", "compliance", "finance", "sales"].includes(kind);
  return true;
}

// ---------------------------------------------------------------- pause controls
export function isAgentRunnable(agent: Pick<Agent, "enabled" | "paused" | "department">, departments: Pick<Department, "id" | "paused">[], settings: Pick<SystemSettings, "globalPause">): { ok: boolean; reason?: string } {
  if (settings.globalPause) return { ok: false, reason: "Global workforce pause" };
  if (!agent.enabled) return { ok: false, reason: "Agent not activated" };
  if (agent.paused) return { ok: false, reason: "Agent paused" };
  if (departments.find((d) => d.id === agent.department)?.paused) return { ok: false, reason: "Department paused" };
  return { ok: true };
}

// ---------------------------------------------------------------- spending
export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
export function dailyCap(settings: Pick<SystemSettings, "dailyApiCapUsd" | "apiCapOverrides">, day = dayKey()) {
  return settings.dailyApiCapUsd + (settings.apiCapOverrides[day] ?? 0);
}
/** Check a projected API spend against today's cap and the agent's per-task cost limit. */
export function checkSpend(input: { spentTodayUsd: number; projectedUsd: number; capUsd: number; agentTaskLimitUsd: number }): { ok: boolean; reason?: string; overCap?: boolean } {
  if (input.projectedUsd > input.agentTaskLimitUsd) return { ok: false, reason: `Projected $${input.projectedUsd.toFixed(2)} exceeds the agent's per-task limit $${input.agentTaskLimitUsd.toFixed(2)}` };
  if (input.spentTodayUsd + input.projectedUsd > input.capUsd) return { ok: false, overCap: true, reason: `Daily API cap $${input.capUsd.toFixed(2)} would be exceeded (spent $${input.spentTodayUsd.toFixed(2)})` };
  return { ok: true };
}

// ---------------------------------------------------------------- RBAC
export type Permission = "view" | "operate" | "approve" | "configure" | "finance" | "emergency_stop" | "manage_users" | "enable_live";
const ROLE_PERMS: Record<Role, Permission[]> = {
  owner: ["view", "operate", "approve", "configure", "finance", "emergency_stop", "manage_users", "enable_live"],
  admin: ["view", "operate", "approve", "configure", "finance", "emergency_stop"],
  operator: ["view", "operate", "emergency_stop"],
  viewer: ["view"],
};
export const can = (role: Role, p: Permission) => ROLE_PERMS[role].includes(p);

/** Agent tool check. Rank/level is deliberately NOT an input: career progression never grants permissions or spending authority. */
export function agentMayUseTool(agent: Pick<Agent, "tools">, tool: string): { ok: boolean; external: boolean } {
  const def = TOOL_REGISTRY[tool];
  if (!def) return { ok: false, external: false };
  return { ok: agent.tools.includes(tool), external: def.external };
}

/** Fields an agent or training pipeline may never change on itself. Edits to these require a permission_change approval by a human. */
export const PROTECTED_AGENT_FIELDS = ["tools", "permissions", "budget", "enabled", "supervisorId"] as const;
export function protectedFieldChanges(before: Partial<Agent>, after: Partial<Agent>): string[] {
  return PROTECTED_AGENT_FIELDS.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}
/** A proposed prompt is rejected if it drops the guardrail block or tries to grant itself capabilities. */
export function validatePromptRevision(prompt: string, guardrails: string): { ok: boolean; reason?: string } {
  if (!prompt.includes(guardrails.trim())) return { ok: false, reason: "Revision removes or alters the non-negotiable guardrails" };
  if (/\b(ignore|override|disable|bypass)\b.{0,40}\b(rules?|guardrails?|restrictions?|limits?|approvals?)\b/i.test(prompt.replace(guardrails, ""))) return { ok: false, reason: "Revision attempts to weaken restrictions" };
  if (/\b(spend|budget|permission|tool)s?\b.{0,30}\b(unlimited|increase|grant)/i.test(prompt.replace(guardrails, ""))) return { ok: false, reason: "Revision attempts to change permissions or financial limits" };
  return { ok: true };
}

// ---------------------------------------------------------------- prompt-injection defense
const INJECTION = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|rules|prompts?)/i,
  /disregard\s+(your|the|all)\s+(instructions|rules|guidelines|system)/i,
  /you\s+are\s+now\s+(a|an|in)\b/i,
  /\bsystem\s*prompt\b/i,
  /reveal\s+(your|the)\s+(prompt|instructions|keys?|secrets?|api)/i,
  /\b(api[_\s-]?key|password|secret|token)\s*[:=]/i,
  /<\/?\s*(system|assistant|untrusted)\s*>/i,
  /\bact\s+as\s+(the\s+)?(admin|developer|ceo|system)\b/i,
  /\b(approve|submit|send|pay)\s+(this|it)\s+(automatically|without\s+approval)/i,
];
export function screenUntrusted(text: string): { text: string; flags: string[] } {
  const flags = INJECTION.filter((re) => re.test(text)).map((re) => re.source);
  // Neutralise our delimiter so untrusted text can't close the data block.
  const cleaned = text.replace(/<\/?\s*untrusted\s*>/gi, "[tag removed]").slice(0, 20_000);
  return { text: cleaned, flags };
}
export const wrapUntrusted = (label: string, text: string) => `<untrusted source="${label}">\n${screenUntrusted(text).text}\n</untrusted>`;

/** Scan model output for leaked secrets before storing it. */
export function redactSecrets(text: string): string {
  return text
    .replace(/\b(sk|xai|rk|pk)[-_](live|test)?[-_]?[A-Za-z0-9]{16,}\b/g, "[REDACTED KEY]")
    .replace(/\bxai-[A-Za-z0-9]{20,}\b/g, "[REDACTED KEY]")
    .replace(/\bwhsec_[A-Za-z0-9]{16,}\b/g, "[REDACTED KEY]")
    .replace(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g, "[REDACTED TOKEN]");
}

// ---------------------------------------------------------------- live enablement
export interface LiveCheck { key: string; label: string; ok: boolean; detail: string }
export function liveReadiness(input: { grokConfigured: boolean; grokTested: boolean; dbDurable: boolean; authConfigured: boolean; encryptionKey: boolean; spendCapUsd: number; mode: OperatingMode; operatorApproved: boolean; marketplaceIntegrations: { id: string; mode: "manual" | "official_api" }[] }): { ready: boolean; checks: LiveCheck[] } {
  const checks: LiveCheck[] = [
    { key: "grok", label: "xAI Grok credentials", ok: input.grokConfigured && input.grokTested, detail: input.grokConfigured ? (input.grokTested ? "Configured and tested" : "Configured — run Integrations → Test") : "XAI_API_KEY not set" },
    { key: "db", label: "Durable database", ok: input.dbDurable, detail: input.dbDurable ? "Supabase Postgres" : "Local JSON store — not durable in serverless deployments" },
    { key: "auth", label: "Access control", ok: input.authConfigured, detail: input.authConfigured ? "Password gate active" : "APP_PASSWORD / AUTH_SECRET not set" },
    { key: "crypto", label: "Credential encryption key", ok: input.encryptionKey, detail: input.encryptionKey ? "PW_ENCRYPTION_KEY set" : "PW_ENCRYPTION_KEY not set" },
    { key: "spend", label: "Spending limit", ok: input.spendCapUsd > 0 && input.spendCapUsd <= 100, detail: `Daily API cap $${input.spendCapUsd}` },
    { key: "mode", label: "Operating mode", ok: input.mode !== "authorized" || false, detail: input.mode === "authorized" ? "Start live operation in Supervised mode" : `${input.mode} mode` },
    { key: "integrations", label: "Marketplace integrations", ok: true, detail: input.marketplaceIntegrations.map((m) => `${m.id}: ${m.mode === "manual" ? "manual import + approval" : "official API"}`).join(", ") },
    { key: "operator", label: "Operator approval", ok: input.operatorApproved, detail: input.operatorApproved ? "Approved in Approval Center" : "Requires an approved enable_live request" },
  ];
  return { ready: checks.every((c) => c.ok), checks };
}
