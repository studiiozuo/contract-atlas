import { route, body } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Expense, FinanceAssumptions, Order } from "@/lib/types";
import { calculate } from "@/lib/engine/finance";
import { getSettings, saveSettings } from "@/lib/services/settings";
import { spend, startOfDay, startOfMonth } from "@/lib/services/budget";

export const GET = route(async () => {
  await requireRole("viewer");
  const s = await getSettings();
  const expenses = (await db.list<Expense>("expenses")).sort((a, b) => b.at.localeCompare(a.at));
  const month = startOfMonth().toISOString();
  const byCat: Record<string, number> = {};
  for (const e of expenses.filter((e) => e.at >= month)) byCat[e.category] = (byCat[e.category] ?? 0) + e.amountUsd;
  const orders = (await db.list<Order>("orders")).filter((o) => !o.demo && o.createdAt >= month && o.status !== "cancelled");
  return {
    assumptions: s.finance,
    budgets: s.budgets,
    permissions: s.permissions,
    projection: calculate(s.finance),
    actual: {
      aiToday: await spend({ since: startOfDay(), categories: ["ai", "generation"] }),
      aiMonth: await spend({ since: startOfMonth(), categories: ["ai", "generation"] }),
      byCategory: byCat,
      revenueMonth: orders.filter((o) => o.status !== "refunded").reduce((a, o) => a + o.total, 0),
      ordersMonth: orders.length,
    },
    expenses: expenses.slice(0, 100),
  };
});
export const POST = route(async (req) => {
  await requireRole("owner");
  const b = await body<{ assumptions: Partial<FinanceAssumptions>; save?: boolean }>(req);
  const s = await getSettings();
  const a = { ...s.finance, ...Object.fromEntries(Object.entries(b.assumptions ?? {}).map(([k, v]) => [k, Number(v)])) } as FinanceAssumptions;
  if (b.save) await saveSettings({ finance: a });
  return { projection: calculate(a), assumptions: a };
});
