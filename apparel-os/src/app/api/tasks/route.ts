import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { AgentTask, Batch } from "@/lib/types";
import { cancelTask, retryTask } from "@/lib/agents/queue";
import { audit } from "@/lib/services/events";

export const GET = route(async (req) => {
  await requireRole("viewer");
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status");
  const batchId = sp.get("batch");
  let tasks = await db.list<AgentTask>("agent_tasks");
  if (status) tasks = tasks.filter((t) => t.status === status);
  if (batchId) tasks = tasks.filter((t) => t.batchId === batchId);
  tasks.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const batches = (await db.list<Batch>("batches")).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20);
  const all = await db.list<AgentTask>("agent_tasks");
  return {
    tasks: tasks.slice(0, 200),
    batches: batches.map((b) => {
      const ts = all.filter((t) => b.taskIds.includes(t.id) || t.batchId === b.id);
      return { ...b, total: ts.length, done: ts.filter((t) => t.status === "done").length, failed: ts.filter((t) => t.status === "failed").length, running: ts.filter((t) => t.status === "running").length };
    }),
  };
});
export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ action: "retry" | "cancel" | "retry_failed"; id?: string; batchId?: string; agentId?: string }>(req);
  if (b.action === "retry_failed") {
    const ts = (await db.list<AgentTask>("agent_tasks")).filter((t) => t.status === "failed" && (!b.batchId || t.batchId === b.batchId) && (!b.agentId || t.agentId === b.agentId));
    for (const t of ts) await retryTask(t.id);
    await audit(actorOf(u), "tasks.retry_failed", undefined, `${ts.length} task(s)`);
    return { retried: ts.length };
  }
  if (!b.id) throw new HttpError(400, "Task id required");
  const r = b.action === "retry" ? await retryTask(b.id) : await cancelTask(b.id);
  if (!r) throw new HttpError(400, b.action === "retry" ? "Only failed or cancelled tasks can be retried" : "Only pending tasks can be cancelled");
  await audit(actorOf(u), `task.${b.action}`, { kind: "task", id: b.id });
  return { ok: true };
});
