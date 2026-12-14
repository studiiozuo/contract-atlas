import "server-only";
// Spending: every AI call / paid action is recorded as an expense; agents check budgets before spending.
import { db, newId, now } from "../db";
import type { AgentConfig, AgentId, Expense, ExpenseCategory } from "../types";
import { getSettings } from "./settings";
import { notify } from "./events";
import { dayKey } from "../format";

export async function recordExpense(e: { category: ExpenseCategory; amountUsd: number; agentId?: AgentId; jobId?: string; note: string; verified?: boolean }) {
  if (!(e.amountUsd > 0)) return null;
  const doc: Expense = { id: newId("exp_"), at: now(), verified: e.verified ?? false, ...e };
  await db.upsert("expenses", doc);
  return doc;
}

export async function spend(opts: { since: Date; categories?: ExpenseCategory[]; agentId?: AgentId }) {
  return (await db.list<Expense>("expenses"))
    .filter((x) => new Date(x.at) >= opts.since && (!opts.categories || opts.categories.includes(x.category)) && (!opts.agentId || x.agentId === opts.agentId))
    .reduce((a, x) => a + x.amountUsd, 0);
}
export const startOfDay = () => new Date(`${dayKey()}T00:00:00.000Z`);
export const startOfMonth = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
};

export interface BudgetCheck { ok: boolean; reason?: string }
/** Called before any AI spend. Essential work (order sync, CX) is never blocked by the AI budget. */
export async function canSpendAi(agentId: AgentId, essential = false): Promise<BudgetCheck> {
  const s = await getSettings();
  if (!s.permissions.allowAiGeneration && !essential) return { ok: false, reason: "AI generation is disabled in Settings" };
  const [day, month, agentDay] = await Promise.all([
    spend({ since: startOfDay(), categories: ["ai", "generation"] }),
    spend({ since: startOfMonth(), categories: ["ai", "generation"] }),
    spend({ since: startOfDay(), agentId }),
  ]);
  const cfg = await db.get<AgentConfig>("agents", agentId);
  if (!essential && day >= s.budgets.aiDailyUsd) return { ok: false, reason: `Daily AI budget reached ($${day.toFixed(2)} of $${s.budgets.aiDailyUsd})` };
  if (!essential && month >= s.budgets.aiMonthlyUsd) return { ok: false, reason: `Monthly AI budget reached ($${month.toFixed(2)} of $${s.budgets.aiMonthlyUsd})` };
  if (!essential && cfg && agentDay >= cfg.dailyBudgetUsd) return { ok: false, reason: `Agent daily budget reached ($${agentDay.toFixed(2)} of $${cfg.dailyBudgetUsd})` };
  if (!essential && day >= s.budgets.aiDailyUsd * 0.8) {
    const key = `budget80-${dayKey()}`;
    if (!(await db.get("notifications", key))) await db.upsert("notifications", { id: key, at: now(), kind: "budget", title: "AI budget at 80%", body: `$${day.toFixed(2)} of $${s.budgets.aiDailyUsd} daily AI budget used.`, links: [{ label: "Financial Center", href: "/financial" }], read: false });
  }
  return { ok: true };
}

export async function designsGeneratedToday() {
  const start = startOfDay().toISOString();
  return (await db.list<{ id: string; createdAt: string }>("designs")).filter((d) => d.createdAt >= start).length;
}
export { notify };
