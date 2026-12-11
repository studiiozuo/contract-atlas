import "server-only";
import { randomBytes } from "node:crypto";
import { AGENTS } from "./agents";
import { audit } from "./audit";
import { db } from "./db/store";
import type { MemberRole, OrgSettings, Organization } from "./db/types";
import { OFFICE_LEVELS } from "./engine/progression";

export const DEFAULT_SETTINGS: OrgSettings = {
  autonomy_mode: "manual",
  workforce_state: "running",
  emergency_stop: false,
  quality_min_score: 80,
  viral_auto_render_min: 70,
  report_hour_utc: 13,
  report_enabled: true,
  income_target_usd: 100,
  estimated_compute_cost_per_render_minute_usd: 0,
};

export function settingsOf(org: Pick<Organization, "settings">): OrgSettings {
  return { ...DEFAULT_SETTINGS, ...(org.settings ?? {}) };
}
export async function getSettings(orgId: string): Promise<OrgSettings> {
  const org = await db().getGlobal("organizations", orgId);
  if (!org) throw new Error("organization not found");
  return settingsOf(org);
}
export async function updateSettings(orgId: string, patch: Partial<OrgSettings>, actor: { type: "user" | "system"; id: string }) {
  const org = await db().getGlobal("organizations", orgId);
  if (!org) throw new Error("organization not found");
  const next = { ...settingsOf(org), ...patch };
  await db().updateGlobal("organizations", orgId, { settings: next });
  await audit(orgId, actor, "settings.update", { table: "organizations", id: orgId }, { patch });
  return next;
}

function slugify(name: string) {
  return `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "org"}-${randomBytes(3).toString("hex")}`;
}

/** Create an organization with its 12 agents, permissions, lean budget limits and level-1 office. */
export async function createOrganization(name: string, ownerId: string, opts: { demo?: boolean; role?: MemberRole } = {}) {
  const store = db();
  const org = await store.insert("organizations", { name, slug: slugify(name), is_demo: !!opts.demo, settings: { ...DEFAULT_SETTINGS } });
  await store.insert("organization_members", { org_id: org.id, user_id: ownerId, role: opts.role ?? "owner" });
  await store.insert("budget_limits", { org_id: org.id });
  for (const a of AGENTS) {
    const agent = await store.insert("agents", {
      org_id: org.id, agent_key: a.key, name: a.name, role: a.role, avatar: JSON.stringify(a.avatar), system_prompt_ref: `agents/prompts/${a.prompt}`,
      permitted_tools: a.tools, requires_approval_for: a.requiresApprovalFor,
    });
    for (const tool of a.tools) await store.insert("agent_permissions", { org_id: org.id, agent_id: agent.id, tool, allowed: true, requires_approval: false });
    for (const tool of a.requiresApprovalFor) await store.insert("agent_permissions", { org_id: org.id, agent_id: agent.id, tool, allowed: true, requires_approval: true });
  }
  await store.insert("office_upgrades", { org_id: org.id, level: 1, name: OFFICE_LEVELS[0].name, threshold_usd: 0, lifetime_received_usd: 0 });
  await audit(org.id, { type: "user", id: ownerId }, "organization.create", { table: "organizations", id: org.id }, { demo: !!opts.demo });
  return org;
}
