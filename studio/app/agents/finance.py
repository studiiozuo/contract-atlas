"""Agent 16 — Financial Controller. Every figure is computed from recorded ledger entries,
orders, projects and agent runs; nothing is projected or sampled."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone

from ..core import operating_budget, operating_spend_this_month
from ..db import get_store

COSTS = {"cost_ai", "cost_generation", "cost_voice", "cost_leads", "cost_subscription", "cost_other"}


def _now():
    return datetime.now(timezone.utc)


def overview() -> dict:
    store = get_store()
    ledger = store.list("studio_ledger")
    today, month = _now().strftime("%Y-%m-%d"), _now().strftime("%Y-%m")

    def total(kinds, prefix):
        return round(sum(float(e["amount_usd"]) for e in ledger
                         if e["kind"] in kinds and (e.get("occurred_at") or "").startswith(prefix)), 2)

    rev_month = total({"revenue"}, month)
    refunds = total({"refund"}, month)
    fees = total({"payment_fee"}, month)
    costs = total(COSTS, month)
    prospects = store.list("studio_prospects")
    projects = store.list("studio_projects")
    orders = store.list("studio_orders")
    proposals = store.list("studio_proposals")
    return {
        "revenue_today": total({"revenue"}, today),
        "revenue_month": rev_month,
        "recurring_revenue": mrr(),
        "qualified_leads": sum(1 for p in prospects if p.get("qualified")),
        "total_leads": len(prospects),
        "active_proposals": sum(1 for p in proposals if p["status"] in ("ready", "sent", "awaiting_discount_approval")),
        "orders_month": sum(1 for o in orders if (o.get("created_at") or "").startswith(month)),
        "projects_in_production": sum(1 for p in projects if p["stage"] != "delivery"),
        "projects_completed": sum(1 for p in projects if p["stage"] == "delivery"),
        "generation_costs_month": total({"cost_generation", "cost_voice"}, month),
        "refunds_month": refunds,
        "fees_month": fees,
        "costs_month": costs,
        "gross_profit_month": round(rev_month - refunds - fees - costs, 2),
        "operating_budget": operating_budget(),
        "operating_spent": operating_spend_this_month(),
        "has_estimates": any(e.get("estimated") and (e.get("occurred_at") or "").startswith(month) for e in ledger),
    }


def mrr() -> float:
    """Monthly plans paid within the last 35 days."""
    cutoff = (_now() - timedelta(days=35)).isoformat()
    total = 0.0
    for o in get_store().list("studio_orders", {"status": "paid"}):
        if (o.get("paid_at") or o.get("created_at") or "") >= cutoff[:19]:
            total += sum(l["total"] for l in o.get("lines", []) if l.get("kind") == "package" and l.get("code") == "monthly")
    return round(total, 2)


def project_margins() -> list[dict]:
    store = get_store()
    ledger = store.list("studio_ledger")
    by_project = defaultdict(float)
    for e in ledger:
        if e.get("project_id") and e["kind"] in COSTS:
            by_project[e["project_id"]] += float(e["amount_usd"])
    fees_by_order = defaultdict(float)
    for e in ledger:
        if e["kind"] in ("payment_fee", "refund") and e.get("order_id"):
            fees_by_order[e["order_id"]] += float(e["amount_usd"])
    projects = store.list("studio_projects")
    per_order = defaultdict(int)
    for p in projects:
        per_order[p["order_id"]] += 1
    pkgs = {p["id"]: p for p in store.list("studio_packages")}
    out = []
    for p in projects:
        price = float(p.get("price_allocated_usd") or 0)
        fee_share = fees_by_order[p["order_id"]] / max(1, per_order[p["order_id"]])
        cost = by_project[p["id"]] + fee_share
        margin = price - cost
        pct = (margin / price * 100) if price else 0
        target = float(pkgs.get(p["package_id"], {}).get("target_margin_pct", 60))
        out.append({"project_id": p["id"], "title": p["title"], "package_id": p["package_id"], "stage": p["stage"],
                    "price": round(price, 2), "cost": round(cost, 2), "margin": round(margin, 2),
                    "margin_pct": round(pct, 1), "target_margin_pct": target,
                    "budget": p.get("production_budget_usd"), "spent": round(by_project[p["id"]], 2),
                    "flag": pct < target or by_project[p["id"]] > float(p.get("production_budget_usd") or 0)})
    return out


def by_package() -> list[dict]:
    agg = defaultdict(lambda: {"projects": 0, "revenue": 0.0, "cost": 0.0})
    for m in project_margins():
        a = agg[m["package_id"]]
        a["projects"] += 1
        a["revenue"] += m["price"]
        a["cost"] += m["cost"]
    return [{"package_id": k, **{kk: round(vv, 2) if isinstance(vv, float) else vv for kk, vv in v.items()},
             "margin_pct": round((v["revenue"] - v["cost"]) / v["revenue"] * 100, 1) if v["revenue"] else None}
            for k, v in agg.items()]


def unit_economics() -> dict:
    store = get_store()
    month = _now().strftime("%Y-%m")
    ledger = [e for e in store.list("studio_ledger") if (e.get("occurred_at") or "").startswith(month)]
    runs = [r for r in store.list("studio_agent_runs") if (r.get("started_at") or "").startswith(month)]
    lead_cost = sum(float(e["amount_usd"]) for e in ledger if e["kind"] == "cost_leads")
    lead_cost += sum(float(r.get("cost_usd") or 0) for r in runs if r["agent"] in ("discovery", "lead_intel"))
    new_leads = sum(1 for p in store.list("studio_prospects") if (p.get("discovered_at") or "").startswith(month))
    ai_by_agent = defaultdict(float)
    for r in runs:
        ai_by_agent[r["agent"]] += float(r.get("cost_usd") or 0)
    won = sum(1 for o in store.list("studio_orders") if (o.get("created_at") or "").startswith(month))
    return {"lead_cost_month": round(lead_cost, 2), "new_leads_month": new_leads,
            "cost_per_lead": round(lead_cost / new_leads, 2) if new_leads else None,
            "orders_month": won,
            "acquisition_cost_per_order": round(lead_cost / won, 2) if won else None,
            "spend_by_agent": {k: round(v, 4) for k, v in sorted(ai_by_agent.items(), key=lambda kv: -kv[1])}}


def outstanding() -> dict:
    store = get_store()
    billable = [r for r in store.list("studio_revisions", {"status": "needs_payment"})]
    renewals = []
    cutoff = (_now() - timedelta(days=30)).isoformat()
    by_customer = defaultdict(list)
    for o in store.list("studio_orders", {"status": "paid"}):
        if any(l.get("code") == "monthly" for l in o.get("lines", [])):
            by_customer[o["customer_email"]].append(o)
    for email, orders in by_customer.items():
        latest = max(orders, key=lambda o: o.get("paid_at") or o["created_at"])
        if (latest.get("paid_at") or latest["created_at"]) < cutoff:
            renewals.append({"customer_email": email, "last_paid": latest.get("paid_at")})
    open_props = [p for p in store.list("studio_proposals", {"status": "sent"})]
    return {"billable_revisions": len(billable), "monthly_renewals_due": renewals,
            "proposals_awaiting_payment": len(open_props),
            "proposal_value_awaiting_payment": round(sum(p["total_usd"] for p in open_props), 2)}
