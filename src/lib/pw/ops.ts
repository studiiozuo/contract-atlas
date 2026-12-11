import "server-only";
// Shared workforce operations used by the engine, API routes and pages.
import { cookies } from "next/headers";
import { DEFAULT_SETTINGS } from "./policy";
import { DEPARTMENTS, defaultRoster } from "./roster";
import { HQ_LEVELS, LEVELS } from "./progression";
import { newId, nowIso, storeFor, type PwStore } from "./store";
import type { Agent, AgentEvent, AuditLog, Department, Env, Notification, SystemSettings } from "./types";

export const ENV_COOKIE = "pw_env";

/** The environment for this request. Live is only reachable after ENABLE LIVE WORKFORCE has passed verification. */
export async function currentEnv(): Promise<Env> {
  const c = (await cookies()).get(ENV_COOKIE)?.value;
  if (c === "live") {
    const live = await getSettings(storeFor("live"));
    if (live.liveEnabled) return "live";
  }
  return "demo";
}
export async function currentStore(): Promise<PwStore> {
  return storeFor(await currentEnv());
}

export async function getSettings(store: PwStore): Promise<SystemSettings> {
  const s = await store.get<SystemSettings>("system_settings", "settings");
  return { ...DEFAULT_SETTINGS, ...s, fees: { ...DEFAULT_SETTINGS.fees, ...s?.fees } };
}
export async function saveSettings(store: PwStore, patch: Partial<SystemSettings>, actor: string) {
  const cur = await getSettings(store);
  const next = { ...cur, ...patch, id: "settings" as const };
  await store.upsert("system_settings", next);
  await audit(store, actor, "settings.update", "system_settings", "settings", Object.keys(patch).join(", "));
  return next;
}

/** Idempotent bootstrap: org, departments, roster, level/HQ reference tables, default settings. */
export async function ensureBootstrap(store: PwStore) {
  const agents = await store.list<Agent>("agents");
  if (agents.length) return;
  const now = nowIso();
  await store.upsert("organizations", { id: "org_pixelspun", name: "PixelSpun", createdAt: now });
  await store.upsert("users", { id: "usr_owner", orgId: "org_pixelspun", email: "owner@pixelspun.local", name: "CEO", role: "owner", createdAt: now });
  await store.upsertMany("departments", DEPARTMENTS);
  await store.upsertMany("agents", defaultRoster(now));
  await store.upsertMany("agent_levels", LEVELS.map((l) => ({ id: `lvl_${l.level}`, ...l })));
  await store.upsertMany("headquarters_levels", HQ_LEVELS.map((l) => ({ id: `hq_${l.level}`, ...l, features: [...l.features] })));
  await store.upsertMany("agent_workstations", defaultRoster(now).map((a) => ({ id: `ws_${a.id}`, agentId: a.id, tier: LEVELS[0].workstation, upgradedAt: now })));
  await store.upsert("system_settings", { ...DEFAULT_SETTINGS });
  await store.upsertMany("marketplace_accounts", [
    { id: "mkt_fiverr", marketplace: "fiverr", handle: "", integration: "manual", scopes: [], connected: false },
    { id: "mkt_upwork", marketplace: "upwork", handle: "", integration: "manual", scopes: [], connected: false },
  ]);
}

export async function getAgents(store: PwStore) {
  await ensureBootstrap(store);
  return (await store.list<Agent>("agents")).sort((a, b) => a.id.localeCompare(b.id));
}
export async function getDepartments(store: PwStore) {
  await ensureBootstrap(store);
  const d = await store.list<Department>("departments");
  return DEPARTMENTS.map((x) => d.find((y) => y.id === x.id) ?? x);
}

export async function audit(store: PwStore, actor: string, action: string, entity: string, entityId?: string, detail?: string) {
  const rec: AuditLog = { id: newId("aud_"), actor, action, entity, entityId, detail, at: nowIso() };
  await store.append("audit_logs", rec);
}

export async function emit(store: PwStore, e: Omit<AgentEvent, "id" | "at">) {
  const ev: AgentEvent = { ...e, id: newId("evt_"), at: nowIso() };
  await store.upsert("agent_events", ev);
  return ev;
}

export async function notify(store: PwStore, n: Omit<Notification, "id" | "at" | "read">) {
  const rec: Notification = { ...n, id: newId("ntf_"), read: false, at: nowIso() };
  await store.upsert("notifications", rec);
  // Optional email fan-out through an operator-configured n8n webhook (authorized integration only).
  const hook = process.env.N8N_NOTIFY_WEBHOOK_URL;
  if (hook && store.env === "live" && ["approval", "payment", "qa_failure", "error", "budget"].includes(n.type)) {
    fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: n.type, title: n.title, body: n.body }) }).catch(() => {});
  }
  return rec;
}

export const SYSTEM = "system";
