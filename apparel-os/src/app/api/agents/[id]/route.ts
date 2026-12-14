import { route } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { AgentId, AgentTask, Expense } from "@/lib/types";
import { agentById } from "@/lib/agents/registry";
import { getAgentConfig } from "@/lib/agents/queue";
import { recentEvents } from "@/lib/services/events";

export const GET = route<{ id: string }>(async (_r, { id }) => {
  await requireRole("viewer");
  const def = agentById(id);
  if (!def) throw new HttpError(404, "Unknown agent");
  const tasks = (await db.list<AgentTask>("agent_tasks")).filter((t) => t.agentId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const expenses = (await db.list<Expense>("expenses")).filter((e) => e.agentId === id).sort((a, b) => b.at.localeCompare(a.at));
  return { agent: def, config: await getAgentConfig(id as AgentId), tasks: tasks.slice(0, 150), events: await recentEvents(100, { agentId: id as AgentId }), expenses: expenses.slice(0, 50), spendTotal: expenses.reduce((a, e) => a + e.amountUsd, 0) };
});
