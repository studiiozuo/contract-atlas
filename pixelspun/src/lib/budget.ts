import "server-only";
// Cost control. Lean defaults: $0 optional paid spend, paid services unauthorized.
// Every paid call (Claude, cloud render, generation) must pass `assertCanSpend` first.
import { db } from "./db/store";
import type { BudgetLimits, ExpenseCategory } from "./db/types";
import { emit } from "./audit";

export class BudgetError extends Error {
  constructor(public code: "paid_services_not_authorized" | "daily_spend_limit" | "token_limit" | "cost_ceiling" | "render_limit" | "storage_limit", message: string) {
    super(message);
  }
}

export async function getLimits(orgId: string): Promise<BudgetLimits> {
  const [l] = await db().list("budget_limits", orgId, {}, { limit: 1 });
  if (l) return l;
  return db().insert("budget_limits", { org_id: orgId });
}

const startOfDay = () => new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z").toISOString();

export async function spentToday(orgId: string, paidOnly = true) {
  const rows = await db().list("expenses", orgId, {}, { gte: ["incurred_at", startOfDay()] });
  return +rows.filter((e) => !paidOnly || e.category !== "rendering" || e.vendor !== "local-ffmpeg").reduce((a, e) => a + e.amount_usd, 0).toFixed(6);
}
export async function tokensToday(orgId: string) {
  const ev = await db().list("agent_events", orgId, { event_type: "ai.usage" }, { gte: ["created_at", startOfDay()] });
  return ev.reduce((a, e) => a + Number((e.data as { tokens?: number }).tokens ?? 0), 0);
}

/** Throws BudgetError unless a paid call of `estimateUsd` is allowed right now. */
export async function assertCanSpend(orgId: string, estimateUsd: number, opts: { tokens?: number; ceilingUsd?: number } = {}) {
  const l = await getLimits(orgId);
  if (!l.paid_services_authorized) throw new BudgetError("paid_services_not_authorized", "Paid services are not authorized (Settings → Budget). Lean mode uses local tools only.");
  if (opts.ceilingUsd !== undefined && opts.ceilingUsd >= 0 && estimateUsd > opts.ceilingUsd) throw new BudgetError("cost_ceiling", `Estimated $${estimateUsd.toFixed(4)} exceeds the task cost ceiling $${opts.ceilingUsd}.`);
  const spent = await spentToday(orgId);
  if (spent + estimateUsd > l.daily_spend_limit_usd) throw new BudgetError("daily_spend_limit", `Daily spend limit $${l.daily_spend_limit_usd} would be exceeded (spent $${spent.toFixed(4)}, estimate $${estimateUsd.toFixed(4)}).`);
  if (opts.tokens && l.max_daily_tokens >= 0 && (await tokensToday(orgId)) + opts.tokens > l.max_daily_tokens) throw new BudgetError("token_limit", `Daily token limit ${l.max_daily_tokens} would be exceeded.`);
  return l;
}

export async function recordExpense(orgId: string, e: { category: ExpenseCategory; vendor: string; amount_usd: number; description: string; agent_key?: string; task_id?: string | null; campaign_id?: string | null; is_estimate?: boolean }) {
  let agentId: string | null = null;
  if (e.agent_key) {
    const [a] = await db().list("agents", orgId, { agent_key: e.agent_key });
    if (a) {
      agentId = a.id;
      await db().update("agents", orgId, a.id, { operating_cost_usd: +(a.operating_cost_usd + e.amount_usd).toFixed(6) });
    }
  }
  const row = await db().insert("expenses", {
    org_id: orgId, category: e.category, vendor: e.vendor, amount_usd: +e.amount_usd.toFixed(6), agent_id: agentId,
    task_id: e.task_id ?? null, campaign_id: e.campaign_id ?? null, description: e.description, is_estimate: e.is_estimate ?? false,
  });
  if (e.amount_usd > 0) await emit(orgId, { agent_key: e.agent_key, task_id: e.task_id, event_type: "expense.recorded", message: `Expense $${e.amount_usd.toFixed(4)} — ${e.description}`, data: { amount_usd: e.amount_usd } });
  return row;
}
