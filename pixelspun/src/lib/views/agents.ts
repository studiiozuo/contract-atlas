import "server-only";
import { AGENTS, DEPARTMENTS, levelForXp } from "../agents";
import { db } from "../db/store";

/** XP needed for the current and next level (level n starts at 50·(n-1)²). */
export function xpProgress(xp: number) {
  const level = levelForXp(xp);
  const cur = 50 * (level - 1) ** 2;
  const next = 50 * level ** 2;
  return { level, cur, next, progress: Math.max(0, Math.min(1, (xp - cur) / (next - cur))) };
}

export async function workforceView(orgId: string) {
  const store = db();
  const [agents, tasks] = await Promise.all([store.list("agents", orgId), store.list("agent_tasks", orgId, {}, { orderBy: "created_at", desc: true, limit: 300 })]);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const rows = AGENTS.map((def) => {
    const a = agents.find((x) => x.agent_key === def.key);
    const cur = a?.current_task_id ? byId.get(a.current_task_id) : null;
    return {
      key: def.key, number: def.number, name: def.name, role: def.role, department: def.department, department_name: DEPARTMENTS[def.department], avatar: def.avatar,
      status: a?.status ?? "IDLE", paused: a?.paused ?? false, xp: a?.xp ?? 0, ...xpProgress(a?.xp ?? 0),
      tasks_completed: a?.tasks_completed ?? 0, tasks_failed: a?.tasks_failed ?? 0, api_tokens: a?.api_tokens ?? 0, api_cost_usd: a?.api_cost_usd ?? 0,
      operating_cost_usd: a?.operating_cost_usd ?? 0, last_active_at: a?.last_active_at ?? null, current_task: cur ? cur.task_type : null,
    };
  });
  return { agents: rows, tasks };
}
