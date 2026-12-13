"""WooCommerce REST API v3 + webhook verification.

Payments run through WooCommerce's Stripe gateway; this app never sees card data.
A payment is treated as verified only when BOTH:
  1. the webhook signature (HMAC-SHA256 of the raw body, base64) matches WC_WEBHOOK_SECRET, and
  2. re-reading the order from the WooCommerce API shows it paid (status processing/completed
     and date_paid set).
"""
from __future__ import annotations

import base64
import hashlib
import hmac

import httpx

from ..config import get_settings

PAID_STATUSES = {"processing", "completed"}


class WooUnavailable(RuntimeError):
    pass


def available() -> bool:
    s = get_settings()
    return bool(s.wp_base_url and s.wc_consumer_key and s.wc_consumer_secret)


def verify_signature(raw_body: bytes, signature: str | None) -> bool:
    secret = get_settings().wc_webhook_secret
    if not secret or not signature:
        return False
    digest = base64.b64encode(hmac.new(secret.encode(), raw_body, hashlib.sha256).digest()).decode()
    return hmac.compare_digest(digest, signature.strip())


def _client() -> httpx.Client:
    s = get_settings()
    if not available():
        raise WooUnavailable("WooCommerce is not configured (WP_BASE_URL, WC_CONSUMER_KEY, WC_CONSUMER_SECRET).")
    if not s.wp_base_url.startswith("https://") and s.is_production:
        raise WooUnavailable("WooCommerce must be reached over HTTPS.")
    return httpx.Client(base_url=f"{s.wp_base_url}/wp-json/wc/v3", auth=(s.wc_consumer_key, s.wc_consumer_secret),
                        timeout=s.outbound_http_timeout)


def _ok(r: httpx.Response, what: str) -> dict | list:
    if r.status_code >= 400:
        raise RuntimeError(f"WooCommerce {what} failed: {r.status_code} {r.text[:300]}")
    return r.json()


def get_order(order_id: int | str) -> dict:
    with _client() as c:
        return _ok(c.get(f"/orders/{order_id}"), "get order")


def is_paid(order: dict) -> bool:
    return order.get("status") in PAID_STATUSES and bool(order.get("date_paid"))


def stripe_fee(order: dict) -> float | None:
    """The WooCommerce Stripe Gateway stores the actual fee in order meta `_stripe_fee`."""
    for m in order.get("meta_data", []):
        if m.get("key") == "_stripe_fee":
            try:
                return float(m.get("value"))
            except (TypeError, ValueError):
                return None
    return None


def product_payload(item: dict, kind: str) -> dict:
    """Map a package or upgrade to a WooCommerce simple, virtual product."""
    desc = item.get("description") or ""
    if item.get("deliverables"):
        desc = "<ul>" + "".join(f"<li>{d}</li>" for d in item["deliverables"]) + "</ul>"
    payload = {
        "name": item["name"] if kind == "package" else f"Add-on: {item['name']}",
        "type": "simple", "virtual": True, "status": "publish" if item.get("active", True) else "draft",
        "regular_price": f"{float(item['price_usd']):.2f}",
        "description": desc,
        "short_description": (f"{item.get('duration_seconds')}-second animation" if kind == "package"
                              else item.get("unit", "")),
        "sku": f"studio-{kind}-{item['id']}",
        "meta_data": [{"key": "_studio_kind", "value": kind}, {"key": "_studio_code", "value": item["id"]}],
    }
    if kind == "package" and item.get("billing") == "monthly":
        # True recurring billing needs the WooCommerce Subscriptions extension (paid). Without it
        # the product is sold as one month at a time; the dashboard flags renewals as due.
        payload["meta_data"].append({"key": "_studio_billing", "value": "monthly"})
    return payload


def upsert_product(item: dict, kind: str) -> dict:
    payload = product_payload(item, kind)
    with _client() as c:
        if item.get("woo_product_id"):
            return _ok(c.put(f"/products/{item['woo_product_id']}", json=payload), "update product")
        existing = _ok(c.get("/products", params={"sku": payload["sku"]}), "find product")
        if existing:
            return _ok(c.put(f"/products/{existing[0]['id']}", json=payload), "update product")
        return _ok(c.post("/products", json=payload), "create product")


def create_refund(order_id: int | str, amount: float, reason: str) -> dict:
    """Issue a refund through the payment gateway (api_refund=true). Only call after founder approval."""
    with _client() as c:
        return _ok(c.post(f"/orders/{order_id}/refunds",
                          json={"amount": f"{amount:.2f}", "reason": reason, "api_refund": True}), "refund")


def checkout_url(woo_product_id: int | str | None, upgrade_ids: list[int] | None = None) -> str | None:
    s = get_settings()
    if not s.wp_base_url or not woo_product_id:
        return None
    url = f"{s.wp_base_url}/checkout/?add-to-cart={woo_product_id}"
    return url


def create_coupon(code: str, percent: float, product_ids: list[int], expires_iso: str | None = None) -> dict:
    """Single-use percentage coupon for an approved discount."""
    body = {"code": code, "discount_type": "percent", "amount": f"{percent:.2f}", "usage_limit": 1,
            "individual_use": True, "product_ids": product_ids}
    if expires_iso:
        body["date_expires"] = expires_iso
    with _client() as c:
        return _ok(c.post("/coupons", json=body), "create coupon")


def add_customer_note(order_id: int | str, note: str) -> dict:
    """WooCommerce emails customer notes to the buyer."""
    with _client() as c:
        return _ok(c.post(f"/orders/{order_id}/notes", json={"note": note, "customer_note": True}), "order note")
