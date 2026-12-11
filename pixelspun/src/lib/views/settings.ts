import "server-only";
import { getLimits } from "../budget";
import { db } from "../db/store";
import { getSettings } from "../org";

export async function settingsView(orgId: string) {
  const store = db();
  const [settings, limits, accounts, members, audit] = await Promise.all([
    getSettings(orgId), getLimits(orgId), store.list("social_accounts", orgId, {}, { orderBy: "created_at" }),
    store.list("organization_members", orgId), store.list("audit_logs", orgId, {}, { orderBy: "created_at", desc: true, limit: 100 }),
  ]);
  const users = await Promise.all(members.map((m) => store.getGlobal("users", m.user_id)));
  const nameOf = new Map(users.filter(Boolean).map((u) => [u!.id, u!.display_name]));
  return {
    settings, limits, accounts,
    members: members.map((m, i) => ({ id: m.id, role: m.role, name: users[i]?.display_name ?? "(deleted user)", email: users[i]?.email ?? "", since: m.created_at })),
    audit: audit.map((a) => ({ id: a.id, at: a.created_at, actor: a.actor_type === "user" ? nameOf.get(a.actor_id) ?? a.actor_id.slice(0, 8) : `${a.actor_type}:${a.actor_id}`, action: a.action, subject: a.subject_table ? `${a.subject_table}/${a.subject_id?.slice(0, 8)}` : "", details: JSON.stringify(a.details).slice(0, 300) })),
  };
}
