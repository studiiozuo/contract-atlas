import "server-only";
// Activity feed (job_events), notification inbox and audit log.
import { db, newId, now } from "../db";
import type { AgentId, AuditLog, EntityRef, JobEvent, Notification } from "../types";

export async function emit(e: Omit<JobEvent, "id" | "at">) {
  const ev: JobEvent = { id: newId("evt_"), at: now(), ...e };
  await db.upsert("job_events", ev);
  return ev;
}
export async function notify(n: Omit<Notification, "id" | "at" | "read">) {
  const doc: Notification = { id: newId("ntf_"), at: now(), read: false, ...n };
  await db.upsert("notifications", doc);
  return doc;
}
export async function audit(actor: string, action: string, entity?: EntityRef, detail?: string) {
  const a: AuditLog = { id: newId("aud_"), at: now(), actor, action, entity, detail };
  await db.upsert("audit_logs", a);
  return a;
}
export async function recentEvents(limit = 60, filter?: { agentId?: AgentId; entityId?: string }) {
  return (await db.list<JobEvent>("job_events"))
    .filter((e) => (!filter?.agentId || e.agentId === filter.agentId) && (!filter?.entityId || e.entity?.id === filter.entityId))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
