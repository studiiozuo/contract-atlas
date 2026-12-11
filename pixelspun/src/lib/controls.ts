import "server-only";
import { audit, emit, notify } from "./audit";
import { db } from "./db/store";
import { getSettings, updateSettings } from "./org";
import { enqueue } from "./orchestrator/queue";

export type Control = "start" | "pause" | "emergency_stop" | "clear_emergency_stop";

export async function workforceControl(orgId: string, userId: string, action: Control) {
  const actor = { type: "user" as const, id: userId };
  let s;
  if (action === "start") s = await updateSettings(orgId, { workforce_state: "running" }, actor);
  else if (action === "pause") s = await updateSettings(orgId, { workforce_state: "paused" }, actor);
  else if (action === "emergency_stop") {
    s = await updateSettings(orgId, { emergency_stop: true, workforce_state: "paused" }, actor);
    // queued processing/publishing work stays queued (not started); running FFmpeg jobs finish their current step.
    await notify(orgId, { kind: "emergency", title: "EMERGENCY STOP engaged", body: "No processing or publishing tasks will start until cleared.", link: "/" });
  } else s = await updateSettings(orgId, { emergency_stop: false }, actor);
  await audit(orgId, actor, `workforce.${action}`);
  await emit(orgId, { agent_key: "ceo_orchestrator", event_type: `workforce.${action}`, level: action === "emergency_stop" ? "error" : "info", message: `Workforce ${action.replace(/_/g, " ")} by user` });
  return s;
}

export async function setAgentPaused(orgId: string, userId: string, agentKey: string, paused: boolean) {
  const [a] = await db().list("agents", orgId, { agent_key: agentKey });
  if (!a) return null;
  const out = await db().update("agents", orgId, a.id, { paused, status: paused ? "BLOCKED" : a.status === "BLOCKED" ? "IDLE" : a.status });
  await audit(orgId, { type: "user", id: userId }, paused ? "agent.pause" : "agent.resume", { table: "agents", id: a.id });
  await emit(orgId, { agent_key: agentKey, event_type: paused ? "agent.paused" : "agent.resumed", level: paused ? "warn" : "info", message: `${a.name} ${paused ? "paused" : "resumed"} by user` });
  return out;
}

/** Scheduled work: daily report at the configured hour, plus reconcile + growth analysis. Idempotent per day. */
export async function scheduleDue(orgId: string, now = new Date()) {
  const s = await getSettings(orgId);
  const day = now.toISOString().slice(0, 10);
  const queued: string[] = [];
  if (s.report_enabled && now.getUTCHours() >= s.report_hour_utc && s.last_report_date !== day) {
    await enqueue(orgId, { task_type: "campaign.verify_freshness", input: {}, idempotency_key: `freshness:${day}`, priority: 45 });
    await enqueue(orgId, { task_type: "rewards.reconcile", input: {}, idempotency_key: `reconcile:${day}`, priority: 40 });
    await enqueue(orgId, { task_type: "growth.analyze", input: {}, idempotency_key: `growth:${day}`, priority: 40 });
    await enqueue(orgId, { task_type: "ceo.daily_report", input: { date: day }, idempotency_key: `report:${day}`, priority: 30 });
    await updateSettings(orgId, { last_report_date: day }, { type: "system", id: "scheduler" });
    queued.push("daily_report");
  }
  return queued;
}
