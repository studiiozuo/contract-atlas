import { route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { AgentId, AuditLog, JobEvent } from "@/lib/types";

export const GET = route(async (req) => {
  await requireRole("viewer");
  const sp = req.nextUrl.searchParams;
  const since = sp.get("since");
  const agent = sp.get("agent") as AgentId | null;
  const entity = sp.get("entity");
  const limit = Math.min(Number(sp.get("limit") ?? 60), 300);
  let ev = await db.list<JobEvent>("job_events");
  if (since) ev = ev.filter((e) => e.at > since);
  if (agent) ev = ev.filter((e) => e.agentId === agent);
  if (entity) ev = ev.filter((e) => e.entity?.id === entity);
  ev.sort((a, b) => b.at.localeCompare(a.at));
  const audits = sp.get("audit") ? (await db.list<AuditLog>("audit_logs")).filter((a) => !entity || a.entity?.id === entity).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit) : undefined;
  return { events: ev.slice(0, limit), audits };
});
