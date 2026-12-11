import "server-only";
import { db } from "./db/store";
import type { AgentEvent, Json } from "./db/types";

export type Actor = { type: "user" | "agent" | "system"; id: string };

export async function audit(orgId: string, actor: Actor, action: string, subject?: { table: string; id: string }, details: Json = {}) {
  await db().insert("audit_logs", {
    org_id: orgId, actor_type: actor.type, actor_id: actor.id, action,
    subject_table: subject?.table ?? null, subject_id: subject?.id ?? null, details,
  });
}

export async function emit(orgId: string, e: { agent_key?: string | null; task_id?: string | null; campaign_id?: string | null; event_type: string; level?: AgentEvent["level"]; message: string; data?: Json }) {
  await db().insert("agent_events", {
    org_id: orgId, agent_key: e.agent_key ?? null, task_id: e.task_id ?? null, campaign_id: e.campaign_id ?? null,
    event_type: e.event_type, level: e.level ?? "info", message: e.message.slice(0, 2000), data: e.data ?? {},
  });
}

export async function notify(orgId: string, n: { kind: string; title: string; body?: string; link?: string; user_id?: string | null }) {
  await db().insert("notifications", { org_id: orgId, kind: n.kind, title: n.title, body: n.body ?? "", link: n.link ?? null, user_id: n.user_id ?? null });
}
