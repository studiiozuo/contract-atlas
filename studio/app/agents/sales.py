"""Agent 07 — Sales Conversion, payment handling (orders → projects), refunds,
and Agent 15 — Customer Retention.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from pydantic import BaseModel, Field

from ..auth import hash_token, new_portal_token
from ..catalog import package, production_budget_for, upgrades
from ..config import get_settings
from ..core import (agent_run, audit, is_approved, on_approve, record_ledger, request_approval)
from ..db import get_setting, get_store, now_iso
from ..integrations import claude, woocommerce
from ..integrations.website import UnsafeUrl, domain_of
from .leads import upsert_prospect

# ─── Inbound inquiries ("Request a free creative concept") ─────────────────
def record_inquiry(data: dict) -> dict:
    store = get_store()
    row = store.insert("studio_inquiries", {**data, "status": "new"})
    website = data.get("website")
    try:
        prospect, _ = upsert_prospect({
            "business_name": data.get("business_name"), "industry": data.get("industry") or "other",
            "website": website, "email": data.get("email"), "phone": data.get("phone"),
            "city": data.get("city"), "source": "inbound_request", "consent_to_contact": True,
            "contact_name": data.get("name"),
        }, "website")
    except UnsafeUrl:
        prospect, _ = upsert_prospect({**{k: data.get(k) for k in ("business_name", "email", "phone", "city")},
                                       "industry": data.get("industry") or "other", "source": "inbound_request",
                                       "consent_to_contact": True}, "website")
    # Someone who asked us is already "interested".
    store.update("studio_prospects", prospect["id"], {"stage": "interested", "inbound": True})
    row = store.update("studio_inquiries", row["id"], {"prospect_id": prospect["id"]})
    audit("website", "inquiry.received", "studio_inquiries", row["id"], {"business": data.get("business_name")})
    return row


class ReplyDraft(BaseModel):
    reply: str = Field(description="Plain-text email reply")
    recommended_package: str
    escalate: bool = Field(description="True if the customer asks for a discount, custom terms, guarantees, "
                                       "legal terms, or anything not in the catalog")
    escalation_reason: str | None = None


SALES_SYSTEM = (
    "You are the sales assistant for a small AI-assisted animation studio. Answer only from the catalog and "
    "policies provided. Never invent testimonials, past clients, capabilities, delivery dates beyond the stated "
    "turnaround, or advertising results (no guarantees of views, leads or sales). Do not offer discounts or "
    "custom terms — set escalate=true and say the founder will follow up personally. Be warm, concise and "
    "end with one clear next step (checkout link or a question)."
)


def _catalog_text() -> str:
    store = get_store()
    lines = []
    for p in store.list("studio_packages", {"active": True}, order="sort", desc=False):
        unit = "/month" if p["billing"] == "monthly" else ""
        lines.append(f"- {p['name']} (${p['price_usd']}{unit}): " + "; ".join(p["deliverables"]) +
                     f". Turnaround about {p['turnaround_days']} days.")
    for u in upgrades():
        lines.append(f"- Add-on {u['name']}: ${u['price_usd']} {u['unit']}")
    return "\n".join(lines)


def draft_reply(inquiry_id: str, actor: str) -> dict:
    store = get_store()
    inq = store.get("studio_inquiries", inquiry_id)
    with agent_run("sales", f"Reply to {inq.get('business_name')}", "studio_inquiries", inquiry_id) as run:
        if not claude.available():
            raise claude.ClaudeUnavailable("Configure ANTHROPIC_API_KEY to draft replies, or reply manually.")
        d = claude.structured(
            ReplyDraft, system=SALES_SYSTEM,
            prompt=f"Catalog:\n{_catalog_text()}\n\nPolicies: revisions as listed per package; refunds per the "
                   f"published refund policy; production starts after payment.\n\nInquiry from "
                   f"{inq.get('name')} at {inq.get('business_name')} ({inq.get('industry')}):\n{inq.get('message')}",
            what="sales reply", run=run, max_tokens=2000)
        store.update("studio_inquiries", inquiry_id, {
            "reply_draft": d.reply, "recommended_package": d.recommended_package,
            "escalate": d.escalate, "escalation_reason": d.escalation_reason, "status": "reply_drafted"})
        run.output = {"escalate": d.escalate}
    return store.get("studio_inquiries", inquiry_id)


# ─── Proposals ─────────────────────────────────────────────────────────────
def create_proposal(prospect_id: str, package_id: str, upgrade_ids: list[str], discount_pct: float,
                    notes: str, actor: str) -> dict:
    store = get_store()
    p = store.get("studio_prospects", prospect_id)
    pkg = package(package_id)
    if not p or not pkg:
        raise KeyError("prospect or package not found")
    ups = [u for u in upgrades() if u["id"] in upgrade_ids]
    subtotal = float(pkg["price_usd"]) + sum(float(u["price_usd"]) for u in ups)
    discount = round(subtotal * max(0.0, discount_pct) / 100, 2)
    raw, h = new_portal_token()
    row = store.insert("studio_proposals", {
        "prospect_id": prospect_id, "package_id": package_id, "upgrade_ids": [u["id"] for u in ups],
        "subtotal_usd": subtotal, "discount_pct": discount_pct, "discount_usd": discount,
        "total_usd": round(subtotal - discount, 2), "notes": notes, "token_hash": h, "token": raw,
        "status": "awaiting_discount_approval" if discount > 0 else "ready",
        "valid_until": (datetime.now(timezone.utc) + timedelta(days=14)).date().isoformat(),
        "checkout_url": woocommerce.checkout_url(pkg.get("woo_product_id")),
        "upgrade_product_ids": [u.get("woo_product_id") for u in ups if u.get("woo_product_id")],
    })
    if discount > 0:
        request_approval("discount", f"{discount_pct:g}% discount for {p['business_name']}", entity="studio_proposals",
                         entity_id=row["id"], requested_by="sales", amount_usd=discount,
                         payload={"subtotal": subtotal, "total": row["total_usd"]})
    audit(actor, "proposal.created", "studio_proposals", row["id"], {"total": row["total_usd"]})
    return row


@on_approve("discount")
def _discount_approved(approval: dict, actor: str) -> dict:
    store = get_store()
    prop = store.get("studio_proposals", approval["entity_id"])
    pkg = package(prop["package_id"])
    result: dict = {}
    if woocommerce.available() and pkg.get("woo_product_id"):
        code = "STUDIO-" + secrets.token_hex(3).upper()
        woocommerce.create_coupon(code, prop["discount_pct"], [int(pkg["woo_product_id"])],
                                  prop["valid_until"] + "T23:59:59")
        result["coupon_code"] = code
        url = woocommerce.checkout_url(pkg["woo_product_id"])
        store.update("studio_proposals", prop["id"], {"coupon_code": code,
                                                       "checkout_url": f"{url}&studio_coupon={code}"})
    else:
        result["note"] = "WooCommerce not configured — create the coupon manually."
    store.update("studio_proposals", prop["id"], {"status": "ready"})
    return result


def mark_proposal_sent(proposal_id: str, actor: str) -> dict:
    store = get_store()
    prop = store.get("studio_proposals", proposal_id)
    if prop["status"] != "ready":
        raise ValueError("Proposal is not ready (discount approval pending?)")
    prop = store.update("studio_proposals", proposal_id, {"status": "sent", "sent_at": now_iso()})
    store.update("studio_prospects", prop["prospect_id"], {"stage": "proposal_sent"})
    audit(actor, "proposal.sent", "studio_proposals", proposal_id)
    return prop


def proposal_for_token(raw: str) -> dict | None:
    store = get_store()
    for prop in store.list("studio_proposals", {"token_hash": hash_token(raw)}):
        pkg = package(prop["package_id"])
        p = store.get("studio_prospects", prop["prospect_id"])
        ups = [u for u in upgrades(active_only=False) if u["id"] in prop["upgrade_ids"]]
        return {"business_name": p["business_name"], "package": pkg, "upgrades": ups,
                **{k: prop[k] for k in ("subtotal_usd", "discount_usd", "total_usd", "valid_until", "notes", "status")},
                "checkout_url": prop.get("checkout_url") if prop["status"] in ("ready", "sent") else None}
    return None


# ─── Payments: WooCommerce order → verified order → projects ───────────────
def _code_from_sku(sku: str) -> tuple[str, str] | None:
    if not sku or not sku.startswith("studio-"):
        return None
    _, kind, code = sku.split("-", 2)
    return kind, code


def process_woo_order(order_id: int | str) -> dict:
    """Called after a signature-verified webhook. Re-reads the order from WooCommerce and
    only proceeds if WooCommerce itself reports it paid."""
    store = get_store()
    order = woocommerce.get_order(order_id)
    existing = store.list("studio_orders", {"woo_order_id": str(order["id"])})
    if existing and order.get("status") == "refunded":
        return _record_refunds(existing[0], order)
    if not woocommerce.is_paid(order):
        return {"status": "ignored", "reason": f"order status {order.get('status')} (not paid)"}
    if existing:
        return _record_refunds(existing[0], order) if order.get("refunds") else {"status": "duplicate", "order_id": existing[0]["id"]}

    with agent_run("finance", f"Verify payment for Woo order #{order['id']}", "woo_order", str(order["id"])) as run:
        billing = order.get("billing", {})
        lines = []
        for li in order.get("line_items", []):
            parsed = _code_from_sku(li.get("sku", ""))
            lines.append({"name": li.get("name"), "qty": li.get("quantity", 1), "total": float(li.get("total", 0)),
                          "kind": parsed[0] if parsed else None, "code": parsed[1] if parsed else None})
        email = (billing.get("email") or "").lower()
        prospect = None
        if email:
            prospect = next(iter(store.list("studio_prospects", {"email": email})), None)
            if not prospect:
                dom = email.split("@")[-1]
                prospect = next((x for x in store.list("studio_prospects") if x.get("dedupe_key") == f"d:{dom}"), None)
        total = float(order.get("total", 0))
        o = store.insert("studio_orders", {
            "woo_order_id": str(order["id"]), "status": "paid", "total_usd": total,
            "currency": order.get("currency"), "paid_at": order.get("date_paid"),
            "customer_name": f"{billing.get('first_name', '')} {billing.get('last_name', '')}".strip(),
            "customer_email": email, "company": billing.get("company"), "lines": lines,
            "prospect_id": prospect["id"] if prospect else None,
            "payment_method": order.get("payment_method_title"),
        })
        record_ledger("revenue", total, description=f"Woo order #{order['id']}", order_id=o["id"],
                      source="woocommerce", external_ref=f"woo:{order['id']}")
        fee = woocommerce.stripe_fee(order)
        if fee is None:
            pct = float(get_setting("payment_fee_pct", 2.9))
            fixed = float(get_setting("payment_fee_fixed_usd", 0.30))
            record_ledger("payment_fee", total * pct / 100 + fixed, description=f"Est. processing fee #{order['id']}",
                          order_id=o["id"], source="estimate", estimated=True, external_ref=f"woo-fee:{order['id']}")
        else:
            record_ledger("payment_fee", fee, description=f"Stripe fee #{order['id']}", order_id=o["id"],
                          source="stripe", external_ref=f"woo-fee:{order['id']}")
        projects = _create_projects(o, lines, order)
        if prospect:
            store.update("studio_prospects", prospect["id"], {"stage": "won", "won_at": now_iso(),
                                                              "customer": True})
        run.output = {"order_id": o["id"], "projects": [p["id"] for p in projects]}
    return {"status": "created", "order_id": o["id"], "projects": [p["id"] for p in projects]}


def _create_projects(order_row: dict, lines: list[dict], woo_order: dict) -> list[dict]:
    store = get_store()
    extras = {l["code"]: l["qty"] for l in lines if l["kind"] == "upgrade"}
    projects = []
    for l in lines:
        if l["kind"] != "package":
            continue
        pkg = package(l["code"])
        if not pkg:
            continue
        videos = pkg.get("monthly_videos") or [{"duration_seconds": pkg["duration_seconds"], "count": 1}]
        n_videos = sum(v["count"] for v in videos)
        total_budget = production_budget_for(pkg, l["total"])
        for qty_i in range(int(l["qty"])):
            for v in videos:
                for i in range(v["count"]):
                    raw, h = new_portal_token()
                    portal_url = f"{get_settings().public_base_url}/portal/{raw}"
                    formats = list(pkg.get("formats", ["16:9"]))
                    proj = store.insert("studio_projects", {
                        "order_id": order_row["id"], "prospect_id": order_row.get("prospect_id"),
                        "package_id": pkg["id"], "title": f"{order_row.get('company') or order_row['customer_name']} — "
                                                          f"{pkg['name']} ({v['duration_seconds']}s)",
                        "customer_email": order_row["customer_email"], "duration_seconds": v["duration_seconds"],
                        "revisions_allowed": pkg["revisions"] + extras.get("extra_revision", 0),
                        "revisions_used": 0, "formats": formats, "extra_formats": extras.get("extra_format", 0),
                        "includes_voiceover": pkg.get("includes_voiceover"),
                        "includes_subtitles": pkg.get("includes_subtitles"),
                        "includes_storyboard": pkg.get("includes_storyboard"),
                        "upgrades": extras, "stage": "onboarding", "stage_history": [
                            {"stage": "payment_verified", "at": now_iso()}, {"stage": "onboarding", "at": now_iso()}],
                        "production_budget_usd": round(total_budget / n_videos, 2), "budget_approved": False,
                        "portal_token_hash": h, "portal_url": portal_url,
                        "price_allocated_usd": round(l["total"] / int(l["qty"]) / n_videos, 2),
                    })
                    request_approval("production_budget", f"Production budget ${proj['production_budget_usd']:.2f} for {proj['title']}",
                                     entity="studio_projects", entity_id=proj["id"], requested_by="director",
                                     amount_usd=proj["production_budget_usd"])
                    projects.append(proj)
    if projects and woocommerce.available():
        try:
            links = "\n".join(p["portal_url"] for p in projects)
            woocommerce.add_customer_note(woo_order["id"], "Thank you! Next step: tell us about your brand and upload "
                                                           f"your logo and assets here:\n{links}")
            for p in projects:
                store.update("studio_projects", p["id"], {"portal_link_sent": True})
        except Exception as e:  # the founder can resend from the dashboard
            audit("system", "portal_link.failed", "studio_orders", order_row["id"], {"error": str(e)})
    return projects


@on_approve("production_budget")
def _budget_approved(approval: dict, actor: str) -> dict:
    get_store().update("studio_projects", approval["entity_id"], {"budget_approved": True})
    return {"budget_approved": True}


@on_approve("budget_overrun")
def _overrun_approved(approval: dict, actor: str) -> dict:
    store = get_store()
    proj = store.get("studio_projects", approval["entity_id"])
    new_budget = float(approval["payload"]["new_budget_usd"])
    store.update("studio_projects", proj["id"], {"production_budget_usd": new_budget})
    return {"production_budget_usd": new_budget}


def _record_refunds(order_row: dict, woo_order: dict) -> dict:
    n = 0
    for r in woo_order.get("refunds", []):
        record_ledger("refund", abs(float(r.get("total", 0))), description=f"Refund on Woo order #{woo_order['id']}",
                      order_id=order_row["id"], source="woocommerce", external_ref=f"woo-refund:{r.get('id')}")
        n += 1
    status = "refunded" if woo_order.get("status") == "refunded" else order_row["status"]
    get_store().update("studio_orders", order_row["id"], {"status": status})
    return {"status": "refunds_recorded", "count": n}


def request_refund(order_id: str, amount: float, reason: str, actor: str) -> dict:
    o = get_store().get("studio_orders", order_id)
    if amount <= 0 or amount > o["total_usd"]:
        raise ValueError("Refund amount must be between 0 and the order total.")
    return request_approval("refund", f"Refund ${amount:.2f} on order #{o['woo_order_id']}", entity="studio_orders",
                            entity_id=order_id, requested_by=actor, amount_usd=amount,
                            payload={"amount": amount, "reason": reason})


@on_approve("refund")
def _refund_approved(approval: dict, actor: str) -> dict:
    o = get_store().get("studio_orders", approval["entity_id"])
    amount = float(approval["payload"]["amount"])
    res = woocommerce.create_refund(o["woo_order_id"], amount, approval["payload"].get("reason", ""))
    record_ledger("refund", amount, description=f"Refund on Woo order #{o['woo_order_id']}", order_id=o["id"],
                  source="woocommerce", external_ref=f"woo-refund:{res.get('id')}")
    return {"woo_refund_id": res.get("id")}


# ─── Agent 15 — Customer Retention ─────────────────────────────────────────
def request_revision(project_id: str, notes: str, by: str) -> dict:
    store = get_store()
    proj = store.get("studio_projects", project_id)
    if proj["stage"] not in ("client_review", "delivery"):
        raise ValueError("Revisions can be requested once a cut is in client review.")
    used = int(proj.get("revisions_used", 0))
    allowed = int(proj.get("revisions_allowed", 0))
    rev = store.insert("studio_revisions", {"project_id": project_id, "notes": notes, "requested_by": by,
                                             "number": used + 1, "billable": used >= allowed,
                                             "status": "needs_payment" if used >= allowed else "open"})
    if used < allowed:
        store.update("studio_projects", project_id, {"revisions_used": used + 1, "stage": "editing"})
    audit(by, "revision.requested", "studio_projects", project_id, {"billable": rev["billable"]})
    return rev


def recommendations(customer_email: str) -> list[dict]:
    """Rule-based follow-on suggestions from the customer's actual purchase history."""
    store = get_store()
    projects = store.list("studio_projects", {"customer_email": customer_email})
    pkgs = [p["package_id"] for p in projects]
    recs = []
    if "monthly" not in pkgs and len(set(p["order_id"] for p in projects)) >= 2:
        recs.append({"package": "monthly", "reason": "Two or more orders — the monthly plan is cheaper per video."})
    if pkgs and set(pkgs) <= {"starter"}:
        recs.append({"package": "growth", "reason": "Add voiceover and subtitles for social feeds watched on mute."})
    if any(p.get("stage") == "delivery" for p in projects) and "monthly" not in pkgs:
        month = datetime.now(timezone.utc).month
        season = {11: "holiday", 12: "holiday", 1: "new-year", 2: "spring", 3: "spring", 4: "spring",
                  5: "summer", 6: "summer", 7: "summer", 8: "back-to-school", 9: "fall", 10: "fall"}[month]
        recs.append({"package": "starter", "reason": f"A short {season} campaign spot built on the existing characters."})
    return recs


def set_portfolio_permission(project_id: str, granted: bool, by: str) -> dict:
    proj = get_store().update("studio_projects", project_id, {"portfolio_permission": granted,
                                                              "portfolio_permission_at": now_iso()})
    audit(by, "portfolio.permission", "studio_projects", project_id, {"granted": granted})
    return proj


def request_publish(project_id: str, actor: str) -> dict:
    proj = get_store().get("studio_projects", project_id)
    if not proj.get("portfolio_permission"):
        raise ValueError("The customer has not given permission to use this work in the portfolio.")
    return request_approval("publish_client_work", f"Publish {proj['title']} to portfolio", entity="studio_projects",
                            entity_id=project_id, requested_by=actor)
