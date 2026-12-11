import { audit } from "@/lib/audit";
import { csv } from "@/lib/csv";
import { db } from "@/lib/db/store";
import { actorOf, route } from "@/lib/http";
import { revenueCenter } from "@/lib/metrics";
import { rangeFrom } from "@/lib/range";

export const GET = route("viewer", async (req, s) => {
  const u = new URL(req.url);
  const type = u.searchParams.get("type") ?? "ledger";
  const { from, to } = rangeFrom(u.searchParams);
  const store = db();
  let rows: Record<string, unknown>[];
  if (type === "clips") rows = (await revenueCenter(s.orgId, from, to)).per_clip;
  else if (type === "campaigns") rows = (await revenueCenter(s.orgId, from, to)).per_campaign;
  else if (type === "expenses") rows = (await store.list("expenses", s.orgId, {}, { orderBy: "incurred_at" })).map((e) => ({ incurred_at: e.incurred_at, category: e.category, vendor: e.vendor, amount_usd: e.amount_usd, is_estimate: e.is_estimate, description: e.description, campaign_id: e.campaign_id }));
  else {
    // ledger: every money movement, labelled by kind — estimates are never shown as cash.
    const [payouts, rewards, expenses] = await Promise.all([store.list("payouts", s.orgId), store.list("reward_transactions", s.orgId), store.list("expenses", s.orgId)]);
    const inR = (iso: string) => (!from || new Date(iso) >= from) && (!to || new Date(iso) < to);
    rows = [
      ...payouts.filter((p) => inR(p.received_at)).map((p) => ({ date: p.received_at, type: p.kind === "payout" ? "RECEIVED_CASH" : "PAYOUT_REVERSAL", amount_usd: p.amount_usd, reference: p.payout_reference, campaign_id: p.campaign_id, note: p.note })),
      ...rewards.filter((r) => inR(r.occurred_at)).map((r) => ({ date: r.occurred_at, type: `REWARD_${r.kind.toUpperCase()}_NOT_CASH`, amount_usd: r.amount_usd, reference: r.campaign_submission_id, campaign_id: r.campaign_id, note: r.note })),
      ...expenses.filter((e) => inR(e.incurred_at)).map((e) => ({ date: e.incurred_at, type: e.is_estimate ? "EXPENSE_ESTIMATE" : "EXPENSE", amount_usd: -e.amount_usd, reference: e.vendor, campaign_id: e.campaign_id, note: e.description })),
    ].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }
  await audit(s.orgId, actorOf(s), "export.csv", undefined, { type });
  return new Response(csv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="pixelspun-${type}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
});
