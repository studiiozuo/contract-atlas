import base64
import hashlib
import hmac
import json

import pytest

from conftest import reachable_evidence


# ─── Auth & roles ──────────────────────────────────────────────────────────
def test_requires_login(client):
    assert client.get("/api/overview").status_code == 401
    assert client.post("/api/auth/login", json={"password": "wrong"}).status_code == 401


def test_assistant_cannot_approve_or_send(client, store):
    client.post("/api/auth/login", json={"password": "assistant-pass-123"})
    assert client.get("/api/overview").status_code == 200
    a = store.insert("studio_approvals", {"kind": "refund", "status": "pending", "entity_id": "x", "requested_by": "t",
                                          "title": "t", "entity": "e", "payload": {}, "amount_usd": 1})
    assert client.post(f"/api/approvals/{a['id']}/decide", json={"approve": True}).status_code == 403
    assert client.put("/api/settings", json={"monthly_operating_budget_usd": 9999}).status_code == 403


def test_login_rate_limited(client):
    codes = [client.post("/api/auth/login", json={"password": "nope"}).status_code for _ in range(10)]
    assert 429 in codes


# ─── Lead intelligence ─────────────────────────────────────────────────────
def test_score_uses_only_evidence():
    from app.agents.leads import score
    full = score({"industry": "restaurant", "places_status": "OPERATIONAL", "review_count": 40}, reachable_evidence())
    assert full["total"] == 25 + 20 + 20 + (2 + 6 + 6) + 15
    none = score({"industry": "restaurant"}, None)
    assert none["criteria"]["visual_opportunity"]["points"] == 0
    assert none["criteria"]["visual_opportunity"]["missing"]
    assert none["criteria"]["contact_availability"]["points"] == 0
    assert none["total"] == 20  # only the recorded industry counts


def test_ssrf_guard_blocks_internal_hosts():
    from app.integrations.website import UnsafeUrl, analyze
    from app.integrations.website import normalize_url
    with pytest.raises(UnsafeUrl):
        normalize_url("file:///etc/passwd")
    for url in ["http://localhost:8000", "http://127.0.0.1", "http://169.254.169.254/latest/meta-data", "http://10.0.0.5"]:
        r = analyze(url)
        assert not r["reachable"] and r["error"]


def test_website_analyzer_extracts_evidence(monkeypatch):
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from app.integrations import website

    pages = {
        "/": b"""<html><head><title>Joe's Roofing</title></head><body><a href="/contact">Contact</a>
        <a href="https://www.facebook.com/joesroofing">fb</a><script>fbq('init','1')</script>
        <p>Free inspection this month! Limited time.</p><p>&copy; 2026 Joe's</p></body></html>""",
        "/contact": b"""<html><body><a href="mailto:office@joes.test">Email</a> Call (512) 555-0199
        <form><input name="email"><textarea name="message"></textarea></form></body></html>""",
        "/robots.txt": b"User-agent: *\nAllow: /\n",
    }

    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            body = pages.get(self.path)
            self.send_response(200 if body else 404)
            self.send_header("Content-Type", "text/plain" if self.path.endswith(".txt") else "text/html")
            self.end_headers()
            self.wfile.write(body or b"")

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    monkeypatch.setattr(website, "assert_public", lambda url: None)  # allow the local test server only here
    r = website.analyze(f"http://127.0.0.1:{srv.server_port}/")
    srv.shutdown()
    assert r["reachable"] and r["title"] == "Joe's Roofing"
    assert r["emails"][0]["value"] == "office@joes.test" and r["emails"][0]["source"].endswith("/contact")
    assert r["phones"][0]["digits"] == "5125550199"
    assert r["has_contact_form"] and "facebook" in r["social"] and r["pixels"][0]["name"] == "meta_pixel"
    assert r["promotions"] and r["copyright_year"] == 2026 and r["video"] == []


def test_dedupe_by_domain(store):
    from app.agents.leads import upsert_prospect
    a, new_a = upsert_prospect({"business_name": "Tacos", "industry": "restaurant", "website": "https://www.tacos.test",
                                "source_urls": ["https://maps/1"]}, "t")
    b, new_b = upsert_prospect({"business_name": "Tacos LLC", "industry": "restaurant", "website": "tacos.test/menu",
                                "phone": "555", "source_urls": ["https://dir/2"]}, "t")
    assert new_a and not new_b and a["id"] == b["id"]
    assert b["phone"] == "555" and b["business_name"] == "Tacos"  # merges gaps, never overwrites
    assert set(b["source_urls"]) == {"https://maps/1", "https://dir/2"}


# ─── Outreach compliance ───────────────────────────────────────────────────
def _qualified_prospect(store):
    from app.agents.leads import score
    ev = reachable_evidence()
    p = store.insert("studio_prospects", {"business_name": "Tacos Test", "industry": "restaurant",
                                          "website": "https://tacos.test", "email": "hello@tacos.test",
                                          "evidence": ev, "score": score({"industry": "restaurant"}, ev)["total"],
                                          "qualified": True, "stage": "qualified", "dedupe_key": "d:tacos.test",
                                          "source_urls": ["https://tacos.test/"]})
    return p


def test_outreach_requires_address_approval_and_honours_unsubscribe(founder, store, monkeypatch):
    p = _qualified_prospect(store)
    r = founder.post(f"/api/prospects/{p['id']}/concepts")
    assert r.status_code == 200 and r.json()["source"] == "playbook" and len(r.json()["concepts"]) == 3

    r = founder.post("/api/outreach", json={"prospect_id": p["id"]})
    assert r.status_code == 409 and "postal address" in r.json()["error"]

    monkeypatch.setenv("STUDIO_POSTAL_ADDRESS", "100 Main St, Austin, TX 78701")
    from app import config
    config.reload_settings()
    r = founder.post("/api/outreach", json={"prospect_id": p["id"]})
    assert r.status_code == 200, r.text
    o = r.json()
    assert o["status"] == "pending_approval"
    assert "100 Main St" in o["body"] and "/u/" in o["body"] and "/preview/" in o["body"]
    assert "Taco Tuesday special" in o["observation"]  # observation comes from recorded evidence

    # Not approved → cannot send.
    assert founder.post(f"/api/outreach/{o['id']}/send", json={"mode": "manual"}).status_code == 409
    appr = store.list("studio_approvals", {"entity_id": o["id"], "status": "pending"})[0]
    assert founder.post(f"/api/approvals/{appr['id']}/decide", json={"approve": True}).status_code == 200
    r = founder.post(f"/api/outreach/{o['id']}/send", json={"mode": "manual"})
    assert r.status_code == 200 and r.json()["status"] == "sent"
    assert store.get("studio_prospects", p["id"])["stage"] == "contacted"

    # Gmail mode without credentials fails honestly instead of pretending.
    # Private preview page renders.
    token = o["body"].split("/preview/")[1].split()[0]
    assert founder.get(f"/preview/{token}").status_code == 200

    # Unsubscribe via the link in the email → suppressed, future drafts blocked.
    unsub = o["body"].split("http://testserver")[-1].strip()
    assert unsub.startswith("/u/")
    assert founder.post(unsub).status_code == 200
    assert store.list("studio_suppression", {"value": "hello@tacos.test"})
    r = founder.post("/api/outreach", json={"prospect_id": p["id"], "kind": "follow_up"})
    assert r.status_code == 409 and "suppression" in r.json()["error"].lower()


def test_editing_outreach_requires_reapproval(founder, store, monkeypatch):
    monkeypatch.setenv("STUDIO_POSTAL_ADDRESS", "100 Main St")
    from app import config
    config.reload_settings()
    p = _qualified_prospect(store)
    founder.post(f"/api/prospects/{p['id']}/concepts")
    o = founder.post("/api/outreach", json={"prospect_id": p["id"]}).json()
    a = store.list("studio_approvals", {"entity_id": o["id"], "status": "pending"})[0]
    founder.post(f"/api/approvals/{a['id']}/decide", json={"approve": True})
    r = founder.put(f"/api/outreach/{o['id']}", json={"subject": "New subject", "body": "Edited body text here for you."})
    assert r.status_code == 200 and r.json()["status"] == "pending_approval"
    assert "/u/" in r.json()["body"]  # footer re-attached
    assert founder.post(f"/api/outreach/{o['id']}/send", json={"mode": "manual"}).status_code == 409


def test_gmail_send_without_credentials_fails_honestly(founder, store, monkeypatch):
    monkeypatch.setenv("STUDIO_POSTAL_ADDRESS", "100 Main St")
    from app import config
    config.reload_settings()
    p = _qualified_prospect(store)
    founder.post(f"/api/prospects/{p['id']}/concepts")
    o = founder.post("/api/outreach", json={"prospect_id": p["id"]}).json()
    a = store.list("studio_approvals", {"entity_id": o["id"], "status": "pending"})[0]
    founder.post(f"/api/approvals/{a['id']}/decide", json={"approve": True})
    r = founder.post(f"/api/outreach/{o['id']}/send", json={"mode": "gmail"})
    assert r.status_code == 503
    assert store.get("studio_outreach", o["id"])["status"] == "approved"  # not marked sent


# ─── Payments ──────────────────────────────────────────────────────────────
def _sig(body: bytes) -> str:
    return base64.b64encode(hmac.new(b"wh-secret", body, hashlib.sha256).digest()).decode()


def _woo_order(status="processing", paid=True):
    return {"id": 501, "status": status, "date_paid": "2026-12-13T10:00:00" if paid else None, "total": "399.00",
            "currency": "USD", "payment_method_title": "Credit card (Stripe)",
            "billing": {"first_name": "Ana", "last_name": "Diaz", "email": "ana@tacos.test", "company": "Tacos Test"},
            "line_items": [{"name": "Growth", "quantity": 1, "total": "399.00", "sku": "studio-package-growth"}],
            "meta_data": [{"key": "_stripe_fee", "value": "11.87"}], "refunds": []}


def test_webhook_rejects_bad_signature(client):
    body = json.dumps({"id": 501}).encode()
    r = client.post("/webhooks/woocommerce", content=body,
                    headers={"x-wc-webhook-signature": "bad", "x-wc-webhook-topic": "order.updated"})
    assert r.status_code == 401


def test_verified_payment_creates_project_once(client, store, monkeypatch):
    from app.integrations import woocommerce
    order = _woo_order()
    monkeypatch.setattr(woocommerce, "get_order", lambda oid: order)
    monkeypatch.setattr(woocommerce, "available", lambda: False)  # no customer note call
    p = _qualified_prospect(store)
    store.update("studio_prospects", p["id"], {"email": "ana@tacos.test"})
    body = json.dumps({"id": 501}).encode()
    h = {"x-wc-webhook-signature": _sig(body), "x-wc-webhook-topic": "order.updated"}
    r = client.post("/webhooks/woocommerce", content=body, headers=h)
    assert r.status_code == 200 and r.json()["status"] == "created", r.text
    projects = store.list("studio_projects")
    assert len(projects) == 1
    proj = projects[0]
    assert proj["stage"] == "onboarding" and proj["revisions_allowed"] == 2 and not proj["budget_approved"]
    assert proj["production_budget_usd"] == pytest.approx(59.85)
    ledger = {e["kind"]: e["amount_usd"] for e in store.list("studio_ledger")}
    assert ledger["revenue"] == 399.0 and ledger["payment_fee"] == 11.87
    assert store.get("studio_prospects", p["id"])["stage"] == "won"
    assert store.list("studio_approvals", {"kind": "production_budget", "status": "pending"})
    # Webhook retries are idempotent.
    r = client.post("/webhooks/woocommerce", content=body, headers=h)
    assert r.json()["status"] == "duplicate" and len(store.list("studio_projects")) == 1
    assert len(store.list("studio_ledger", {"kind": "revenue"})) == 1


def test_unpaid_order_is_ignored(client, store, monkeypatch):
    from app.integrations import woocommerce
    monkeypatch.setattr(woocommerce, "get_order", lambda oid: _woo_order("pending", paid=False))
    body = json.dumps({"id": 501}).encode()
    r = client.post("/webhooks/woocommerce", content=body,
                    headers={"x-wc-webhook-signature": _sig(body), "x-wc-webhook-topic": "order.created"})
    assert r.json()["status"] == "ignored" and not store.list("studio_projects")


def test_monthly_plan_creates_six_projects(client, store, monkeypatch):
    from app.integrations import woocommerce
    order = _woo_order()
    order["total"] = "999.00"
    order["line_items"] = [{"name": "Monthly", "quantity": 1, "total": "999.00", "sku": "studio-package-monthly"},
                           {"name": "Extra revision", "quantity": 1, "total": "49.00", "sku": "studio-upgrade-extra_revision"}]
    monkeypatch.setattr(woocommerce, "get_order", lambda oid: order)
    monkeypatch.setattr(woocommerce, "available", lambda: False)
    body = json.dumps({"id": 501}).encode()
    client.post("/webhooks/woocommerce", content=body, headers={"x-wc-webhook-signature": _sig(body),
                                                                 "x-wc-webhook-topic": "order.updated"})
    projects = store.list("studio_projects")
    assert sorted(p["duration_seconds"] for p in projects) == [15, 15, 15, 15, 30, 30]
    assert all(p["revisions_allowed"] == 3 for p in projects)


# ─── Proposals & discounts ─────────────────────────────────────────────────
def test_discount_needs_approval(founder, store):
    p = _qualified_prospect(store)
    r = founder.post("/api/proposals", json={"prospect_id": p["id"], "package_id": "growth",
                                            "upgrade_ids": ["extra_format"], "discount_pct": 10})
    prop = r.json()
    assert prop["status"] == "awaiting_discount_approval" and prop["total_usd"] == pytest.approx(394.2)
    assert founder.post(f"/api/proposals/{prop['id']}/sent").status_code == 400
    a = store.list("studio_approvals", {"kind": "discount"})[0]
    founder.post(f"/api/approvals/{a['id']}/decide", json={"approve": True})
    assert founder.post(f"/api/proposals/{prop['id']}/sent").status_code == 200
    assert store.get("studio_prospects", p["id"])["stage"] == "proposal_sent"


def test_public_concept_request_requires_plugin_key_and_consent(client, store):
    data = {"name": "Ana", "email": "ana@example.com", "business_name": "Shop", "consent": True, "message": "Hi"}
    assert client.post("/api/public/concept-request", json=data).status_code == 401
    h = {"x-studio-key": "plugin-secret"}
    assert client.post("/api/public/concept-request", json={**data, "consent": False}, headers=h).status_code == 400
    r = client.post("/api/public/concept-request", json=data, headers=h)
    assert r.status_code == 200
    p = store.list("studio_prospects")[0]
    assert p["stage"] == "interested" and p["consent_to_contact"]
    # Honeypot submissions are accepted silently but not stored.
    client.post("/api/public/concept-request", json={**data, "email": "bot@example.com", "company_fax": "spam"}, headers=h)
    assert len(store.list("studio_inquiries")) == 1


def test_public_catalog_exposes_only_public_fields(client):
    d = client.get("/api/public/catalog").json()
    assert [p["id"] for p in d["packages"]] == ["starter", "growth", "premium", "monthly"]
    assert "production_budget_pct" not in d["packages"][0] and "target_margin_pct" not in d["packages"][0]


def test_catalog_price_edit_is_founder_only(founder, store):
    r = founder.patch("/api/catalog/packages/starter", json={"price_usd": 179, "production_budget_pct": 20})
    assert r.status_code == 200 and r.json()["price_usd"] == 179 and r.json()["woo_synced"] is False
    assert founder.get("/api/public/catalog").json()["packages"][0]["price_usd"] == 179


def test_new_subscription_is_only_an_approval_request(founder, store):
    """A spend request queues an approval; approving it buys nothing and records no cost."""
    r = founder.post("/api/spend-requests", json={"vendor": "Voice vendor", "description": "Starter plan for VO",
                                                   "amount_usd": 22, "recurring": True})
    assert r.status_code == 200, r.text
    a = r.json()
    assert a["kind"] == "new_subscription" and a["status"] == "pending" and a["amount_usd"] == 22
    assert founder.post(f"/api/approvals/{a['id']}/decide", json={"approve": True}).status_code == 200
    assert store.list("studio_ledger") == []
