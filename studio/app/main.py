"""HTTP API and pages."""
from __future__ import annotations

import html
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, EmailStr, Field

from . import auth, storage
from .agents import director, finance, leads, outreach, production, sales
from .agents.registry import AGENTS, PRODUCTION_STAGE_LABELS, PRODUCTION_STAGES, SALES_STAGE_LABELS, SALES_STAGES
from .auth import require_cron, require_founder, require_plugin, require_user
from .catalog import packages, seed_catalog, upgrades
from .config import ROOT, get_settings
from .core import (APPROVAL_KINDS, ApprovalError, BudgetExceeded, audit, decide, operating_budget,
                   record_ledger)
from .db import StoreError, get_setting, get_store, now_iso, put_setting
from .industries import INDUSTRIES
from .integrations import claude, gmail, places, woocommerce
from .integrations.production_services import RatesMissing, elevenlabs_available, rates
from .integrations.website import UnsafeUrl

WEB = ROOT / "web"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    s = get_settings()
    if s.is_production:
        problems = s.validate_for_production()
        if problems:
            raise RuntimeError("Refusing to start: " + " ".join(problems))
    seed_catalog()
    yield


app = FastAPI(title="Studio Command Center", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


# ─── Headers, errors ───────────────────────────────────────────────────────

@app.middleware("http")
async def _security_headers(request: Request, call_next):
    resp: Response = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data: https:; media-src 'self' https:; style-src 'self' 'unsafe-inline'; "
        "script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    if get_settings().is_production:
        resp.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return resp


def _err(status: int):
    async def handler(_request: Request, exc: Exception):
        return JSONResponse({"error": str(exc)}, status_code=status)
    return handler


for exc, code in [(production.GateError, 409), (outreach.OutreachBlocked, 409), (BudgetExceeded, 402),
                  (ApprovalError, 409), (ValueError, 400), (KeyError, 404), (UnsafeUrl, 400), (RatesMissing, 409),
                  (claude.ClaudeUnavailable, 503), (woocommerce.WooUnavailable, 503), (gmail.GmailUnavailable, 503),
                  (places.PlacesUnavailable, 503), (claude.ClaudeRefused, 422), (StoreError, 500)]:
    app.add_exception_handler(exc, _err(code))


_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(key: str, limit: int, window: int = 60) -> None:
    q = _hits[key]
    now = time.time()
    while q and q[0] < now - window:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "Too many requests — try again shortly.")
    q.append(now)


def _ip(request: Request) -> str:
    return (request.headers.get("x-forwarded-for", "").split(",")[0].strip()
            or (request.client.host if request.client else "unknown"))


# ─── Auth ──────────────────────────────────────────────────────────────────
class Login(BaseModel):
    password: str


@app.post("/api/auth/login")
def login(body: Login, request: Request):
    rate_limit(f"login:{_ip(request)}", 8, 300)
    role = auth.check_password(body.password)
    if not role:
        audit("anonymous", "auth.failed", detail={"ip": _ip(request)})
        raise HTTPException(401, "Incorrect password")
    resp = JSONResponse({"role": role})
    resp.set_cookie(auth.COOKIE, auth.session_token(role), max_age=auth.SESSION_TTL, httponly=True,
                    samesite="strict", secure=get_settings().is_production)
    audit(role, "auth.login", detail={"ip": _ip(request)})
    return resp


@app.post("/api/auth/logout")
def logout():
    resp = JSONResponse({"ok": True})
    resp.delete_cookie(auth.COOKIE)
    return resp


@app.get("/api/auth/me")
def me(request: Request):
    s = get_settings()
    return {"role": auth.current_role(request), "studio_name": s.studio_name,
            "password_configured": bool(s.founder_password)}


# ─── Overview, agents, activity ────────────────────────────────────────────
@app.get("/api/overview")
def api_overview(_: str = Depends(require_user)):
    store = get_store()
    return {"kpis": finance.overview(),
            "pending_approvals": len(store.list("studio_approvals", {"status": "pending"})),
            "integrations": get_settings().integration_flags(),
            "activity": activity(limit=25)}


def activity(limit: int = 50) -> list[dict]:
    store = get_store()
    runs = [{"type": "agent", "at": r.get("finished_at") or r["started_at"], "agent": r["agent"], "status": r["status"],
             "text": r["task"], "cost_usd": r.get("cost_usd"), "error": r.get("error")}
            for r in store.list("studio_agent_runs", limit=limit)]
    audits = [{"type": "audit", "at": a["created_at"], "actor": a["actor"], "text": a["action"],
               "entity": a.get("entity")} for a in store.list("studio_audit", limit=limit)]
    return sorted(runs + audits, key=lambda x: x["at"] or "", reverse=True)[:limit]


@app.get("/api/activity")
def api_activity(_: str = Depends(require_user)):
    return activity(100)


@app.get("/api/agents")
def api_agents(_: str = Depends(require_user)):
    store = get_store()
    runs = store.list("studio_agent_runs")
    pending = store.list("studio_approvals", {"status": "pending"})
    flags = get_settings().integration_flags()
    out = []
    for a in AGENTS:
        mine = [r for r in runs if r["agent"] == a["code"]]
        running = [r for r in mine if r["status"] == "running"]
        ok = [r for r in mine if r["status"] == "succeeded"]
        out.append({**a, "running": bool(running), "current": running[0]["task"] if running else None,
                    "completed": len(ok), "failed": sum(1 for r in mine if r["status"] == "failed"),
                    "pending_approvals": sum(1 for p in pending if p["requested_by"] == a["code"]),
                    "cost_usd": round(sum(float(r.get("cost_usd") or 0) for r in mine), 4),
                    "last_success": ok[0]["finished_at"] if ok else None,
                    "last_error": next((r.get("error") for r in mine if r["status"] == "failed"), None)})
    return {"agents": out, "integrations": flags}


# ─── Leads ─────────────────────────────────────────────────────────────────
@app.get("/api/prospects")
def list_prospects(q: str = "", industry: str = "", city: str = "", stage: str = "", min_score: int = 0,
                   _: str = Depends(require_user)):
    rows = get_store().list("studio_prospects", {"industry": industry} if industry else None, order="score")
    ql, cl = q.lower(), city.lower()
    out = []
    for p in rows:
        if ql and ql not in (p.get("business_name") or "").lower() and ql not in (p.get("website") or "").lower():
            continue
        if cl and cl not in ((p.get("city") or "") + " " + (p.get("address") or "") + " " + (p.get("location_query") or "")).lower():
            continue
        if stage and p.get("stage") != stage:
            continue
        if (p.get("score") or 0) < min_score:
            continue
        out.append({k: p.get(k) for k in ("id", "business_name", "industry", "website", "email", "phone", "city",
                                          "address", "location_query", "score", "qualified", "stage", "source",
                                          "discovered_at", "unsubscribed")})
    return out


@app.get("/api/prospects/{pid}")
def get_prospect(pid: str, _: str = Depends(require_user)):
    store = get_store()
    p = store.get("studio_prospects", pid)
    if not p:
        raise HTTPException(404, "Not found")
    return {**p, "concepts": store.list("studio_concepts", {"prospect_id": pid}),
            "outreach": store.list("studio_outreach", {"prospect_id": pid}),
            "proposals": store.list("studio_proposals", {"prospect_id": pid})}


class ProspectIn(BaseModel):
    business_name: str = Field(min_length=1, max_length=200)
    industry: str = "other"
    website: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    city: str | None = None
    source_url: str | None = None


@app.post("/api/prospects")
def create_prospect(body: ProspectIn, role: str = Depends(require_user)):
    data = body.model_dump()
    src = data.pop("source_url")
    row, created = leads.upsert_prospect({**data, "source": "manual", "source_urls": [src] if src else []}, role)
    return {"prospect": row, "created": created}


class StagePatch(BaseModel):
    stage: str | None = None
    notes: str | None = None


@app.patch("/api/prospects/{pid}")
def patch_prospect(pid: str, body: StagePatch, role: str = Depends(require_user)):
    patch = {}
    if body.stage:
        if body.stage not in SALES_STAGES:
            raise HTTPException(400, "Unknown stage")
        if body.stage == "outreach_approved":
            raise HTTPException(409, "Outreach is approved from the Approvals queue.")
        if body.stage in ("payment_received", "won") and role != "founder":
            raise HTTPException(403, "Founder only")
        patch["stage"] = body.stage
    if body.notes is not None:
        patch["notes"] = body.notes[:5000]
    p = get_store().update("studio_prospects", pid, patch)
    audit(role, "prospect.updated", "studio_prospects", pid, patch)
    return p


@app.post("/api/prospects/{pid}/score")
def score_prospect(pid: str, role: str = Depends(require_user)):
    return leads.enrich_and_score(pid, role)


@app.post("/api/prospects/{pid}/concepts")
def concepts_for(pid: str, role: str = Depends(require_user)):
    return leads.create_concepts(pid, role)


@app.post("/api/concepts/{cid}/demo")
def demo_for(cid: str, role: str = Depends(require_user)):
    return leads.create_demo(cid, role)


class SelectConcept(BaseModel):
    index: int = Field(ge=0, le=2)


@app.post("/api/concepts/{cid}/select")
def select_concept(cid: str, body: SelectConcept, role: str = Depends(require_user)):
    return get_store().update("studio_concepts", cid, {"selected_index": body.index})


class DiscoverIn(BaseModel):
    industry: str
    location: str = Field(min_length=2, max_length=120)
    source: str = "places"
    limit: int = Field(20, ge=1, le=100)


@app.post("/api/discover")
def discover(body: DiscoverIn, role: str = Depends(require_user)):
    if body.industry not in INDUSTRIES:
        raise HTTPException(400, "Unknown industry")
    if body.source == "places":
        return leads.discover_places(body.industry, body.location, body.limit, role)
    if body.source == "research":
        return leads.discover_research(body.industry, body.location, body.limit, role)
    raise HTTPException(400, "source must be places or research")


@app.post("/api/prospects/import")
async def import_prospects(file: UploadFile = File(...), role: str = Depends(require_user)):
    data = await file.read()
    if len(data) > 5_000_000:
        raise HTTPException(413, "CSV too large")
    return leads.import_csv(data.decode("utf-8-sig", errors="replace"), role)


@app.get("/api/meta")
def meta(_: str = Depends(require_user)):
    return {"industries": {k: v["label"] for k, v in INDUSTRIES.items()},
            "sales_stages": [{"id": s, "label": SALES_STAGE_LABELS[s]} for s in SALES_STAGES],
            "production_stages": [{"id": s, "label": PRODUCTION_STAGE_LABELS[s]} for s in PRODUCTION_STAGES],
            "approval_kinds": APPROVAL_KINDS, "csv_columns": leads.CSV_FIELDS}


# ─── Outreach ──────────────────────────────────────────────────────────────
@app.get("/api/outreach")
def list_outreach(status: str = "", _: str = Depends(require_user)):
    store = get_store()
    rows = store.list("studio_outreach", {"status": status} if status else None)
    names = {p["id"]: p["business_name"] for p in store.list("studio_prospects")}
    return [{**o, "business_name": names.get(o["prospect_id"])} for o in rows]


class DraftIn(BaseModel):
    prospect_id: str
    concept_id: str | None = None
    kind: str = "initial"


@app.post("/api/outreach")
def create_draft(body: DraftIn, role: str = Depends(require_user)):
    if body.kind not in ("initial", "follow_up"):
        raise HTTPException(400, "kind must be initial or follow_up")
    return outreach.draft_outreach(body.prospect_id, body.concept_id, role, body.kind)


class OutreachEdit(BaseModel):
    subject: str = Field(min_length=3, max_length=120)
    body: str = Field(min_length=20, max_length=6000)


@app.put("/api/outreach/{oid}")
def edit_outreach(oid: str, body: OutreachEdit, role: str = Depends(require_user)):
    store = get_store()
    o = store.get("studio_outreach", oid)
    if o["status"] not in ("pending_approval", "approved", "rejected"):
        raise HTTPException(409, "Sent messages can't be edited.")
    p = store.get("studio_prospects", o["prospect_id"])
    unsub = outreach.unsubscribe_url(p["id"], o["to_email"])
    text = body.body if unsub in body.body else body.body.rstrip() + outreach.footer(p["id"], o["to_email"])
    # Any edit invalidates a previous approval: the founder approves exactly what is sent.
    for a in store.list("studio_approvals", {"entity_id": oid, "kind": "external_outreach"}):
        if a["status"] in ("approved", "pending"):
            store.update("studio_approvals", a["id"], {"status": "superseded"})
    o = store.update("studio_outreach", oid, {"subject": body.subject, "body": text, "status": "pending_approval"})
    from .core import request_approval
    appr = request_approval("external_outreach", f"Email to {p['business_name']}: {body.subject}", entity="studio_outreach",
                            entity_id=oid, requested_by="outreach", payload={"to": o["to_email"], "subject": body.subject})
    audit(role, "outreach.edited", "studio_outreach", oid)
    return store.update("studio_outreach", oid, {"approval_id": appr["id"]})


class SendIn(BaseModel):
    mode: str = "gmail"


@app.post("/api/outreach/{oid}/send")
def send_outreach(oid: str, body: SendIn, role: str = Depends(require_founder)):
    if body.mode not in ("gmail", "manual"):
        raise HTTPException(400, "mode must be gmail or manual")
    return outreach.send(oid, role, body.mode)


class ReplyIn(BaseModel):
    outcome: str  # interested | not_interested | unsubscribe


@app.post("/api/outreach/{oid}/response")
def record_response(oid: str, body: ReplyIn, role: str = Depends(require_user)):
    store = get_store()
    o = store.get("studio_outreach", oid)
    store.update("studio_outreach", oid, {"response": body.outcome, "response_at": now_iso()})
    if body.outcome == "interested":
        store.update("studio_prospects", o["prospect_id"], {"stage": "interested"})
    elif body.outcome == "not_interested":
        store.update("studio_prospects", o["prospect_id"], {"stage": "lost", "lost_reason": "not interested"})
    elif body.outcome == "unsubscribe":
        outreach.suppress(o["to_email"], "replied asking not to be contacted", role)
        store.update("studio_prospects", o["prospect_id"], {"unsubscribed": True, "stage": "lost"})
    else:
        raise HTTPException(400, "Unknown outcome")
    audit(role, "outreach.response", "studio_outreach", oid, {"outcome": body.outcome})
    return {"ok": True}


@app.get("/api/suppression")
def list_suppression(_: str = Depends(require_user)):
    return get_store().list("studio_suppression")


class SuppressIn(BaseModel):
    value: str = Field(min_length=3, max_length=254)
    reason: str = "manual"


@app.post("/api/suppression")
def add_suppression(body: SuppressIn, role: str = Depends(require_user)):
    return outreach.suppress(body.value, body.reason, role)


# ─── Inquiries & proposals ─────────────────────────────────────────────────
@app.get("/api/inquiries")
def list_inquiries(_: str = Depends(require_user)):
    return get_store().list("studio_inquiries")


@app.post("/api/inquiries/{iid}/reply-draft")
def inquiry_reply(iid: str, role: str = Depends(require_user)):
    return sales.draft_reply(iid, role)


class ProposalIn(BaseModel):
    prospect_id: str
    package_id: str
    upgrade_ids: list[str] = []
    discount_pct: float = Field(0, ge=0, le=50)
    notes: str = Field("", max_length=3000)


@app.get("/api/proposals")
def list_proposals(_: str = Depends(require_user)):
    store = get_store()
    names = {p["id"]: p["business_name"] for p in store.list("studio_prospects")}
    return [{**{k: v for k, v in p.items() if k != "token"}, "business_name": names.get(p["prospect_id"]),
             "public_url": f"{get_settings().public_base_url}/proposal/{p['token']}"}
            for p in store.list("studio_proposals")]


@app.post("/api/proposals")
def new_proposal(body: ProposalIn, role: str = Depends(require_user)):
    return sales.create_proposal(body.prospect_id, body.package_id, body.upgrade_ids, body.discount_pct, body.notes, role)


@app.post("/api/proposals/{pid}/sent")
def proposal_sent(pid: str, role: str = Depends(require_user)):
    return sales.mark_proposal_sent(pid, role)


# ─── Approvals ─────────────────────────────────────────────────────────────
@app.get("/api/approvals")
def list_approvals(status: str = "pending", _: str = Depends(require_user)):
    return get_store().list("studio_approvals", {"status": status} if status else None)


class DecideIn(BaseModel):
    approve: bool
    note: str = ""


@app.post("/api/approvals/{aid}/decide")
def decide_approval(aid: str, body: DecideIn, role: str = Depends(require_founder)):
    return decide(aid, body.approve, role, body.note)


# ─── Orders & projects ─────────────────────────────────────────────────────
@app.get("/api/orders")
def list_orders(_: str = Depends(require_user)):
    return get_store().list("studio_orders")


class RefundIn(BaseModel):
    amount: float = Field(gt=0)
    reason: str = Field(min_length=3, max_length=500)


@app.post("/api/orders/{oid}/refund")
def refund(oid: str, body: RefundIn, role: str = Depends(require_founder)):
    return sales.request_refund(oid, body.amount, body.reason, role)


@app.get("/api/projects")
def list_projects(_: str = Depends(require_user)):
    return [{k: v for k, v in p.items() if k not in ("portal_token_hash",)} for p in get_store().list("studio_projects")]


@app.get("/api/projects/{pid}")
def get_project(pid: str, _: str = Depends(require_user)):
    store = get_store()
    p = store.get("studio_projects", pid)
    if not p:
        raise HTTPException(404, "Not found")
    p.pop("portal_token_hash", None)
    return {**p, "documents": store.list("studio_documents", {"project_id": pid}),
            "assets": store.list("studio_assets", {"project_id": pid}),
            "renders": store.list("studio_renders", {"project_id": pid}, order="scene_no", desc=False),
            "revisions": store.list("studio_revisions", {"project_id": pid}),
            "ledger": store.list("studio_ledger", {"project_id": pid}),
            "recommendations": sales.recommendations(p["customer_email"])}


class StageIn(BaseModel):
    stage: str
    note: str = ""


@app.post("/api/projects/{pid}/stage")
def project_stage(pid: str, body: StageIn, role: str = Depends(require_founder)):
    gated = {"asset_creation", "animation", "editing", "quality_control", "client_review", "delivery"}
    if body.stage in gated:
        production.storyboard_ready(pid)  # no skipping the storyboard/budget gate by hand
    return production.set_stage(pid, body.stage, role, body.note)


@app.post("/api/projects/{pid}/brief")
def project_brief(pid: str, _: str = Depends(require_user)):
    return production.build_brief(pid)


class FeedbackIn(BaseModel):
    feedback: str = ""


@app.post("/api/projects/{pid}/script")
def project_script(pid: str, body: FeedbackIn, role: str = Depends(require_user)):
    return production.write_script(pid, role, body.feedback)


class ManualScript(BaseModel):
    script: dict[str, Any]


@app.put("/api/projects/{pid}/script")
def project_script_manual(pid: str, body: ManualScript, role: str = Depends(require_user)):
    return production.save_script_manual(pid, body.script, role)


@app.post("/api/documents/{did}/approve")
def approve_doc(did: str, role: str = Depends(require_founder)):
    return production.approve_document(did, role)


@app.post("/api/projects/{pid}/storyboard")
def project_storyboard(pid: str, role: str = Depends(require_user)):
    return production.write_storyboard(pid, role)


@app.post("/api/projects/{pid}/renders")
def project_renders(pid: str, role: str = Depends(require_user)):
    return production.create_render_jobs(pid, role)


class RenderResult(BaseModel):
    succeeded: bool
    actual_usd: float = Field(0, ge=0)
    result_url: str | None = None
    notes: str = ""


@app.post("/api/renders/{rid}/result")
def render_result(rid: str, body: RenderResult, role: str = Depends(require_founder)):
    if body.result_url and not body.result_url.startswith("https://"):
        raise HTTPException(400, "Result URL must be https://")
    return production.register_render_result(rid, succeeded=body.succeeded, actual_usd=body.actual_usd,
                                             result_key=None, result_url=body.result_url, notes=body.notes, actor=role)


@app.post("/api/renders/{rid}/retry")
def render_retry(rid: str, role: str = Depends(require_user)):
    return production.retry_render(rid, role)


@app.get("/api/renders")
def list_renders(status: str = "", _: str = Depends(require_user)):
    return get_store().list("studio_renders", {"status": status} if status else None)


@app.post("/api/projects/{pid}/assets")
async def upload_asset(pid: str, kind: str = Form(...), permission: str = Form(...), license_note: str = Form(""),
                       file: UploadFile = File(...), role: str = Depends(require_user)):
    if permission not in ("owned", "licensed", "customer_authorized"):
        raise HTTPException(400, "Record the asset's permission: owned, licensed or customer_authorized.")
    if kind in ("music", "voiceover") and permission == "licensed" and not license_note.strip():
        raise HTTPException(400, "Licensed audio needs a licence note (source, licence ID).")
    return await _store_asset(pid, kind, permission, license_note, file, role)


async def _store_asset(pid: str, kind: str, permission: str, license_note: str, file: UploadFile, actor: str) -> dict:
    if kind not in ("logo", "brand_guidelines", "product_photo", "image", "music", "voiceover", "sfx", "other"):
        raise HTTPException(400, "Unknown asset kind")
    name = storage.safe_name(file.filename or "upload")
    if Path(name).suffix.lower() not in storage.ALLOWED_UPLOAD:
        raise HTTPException(400, "File type not allowed")
    data = await file.read()
    if len(data) > storage.MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File too large")
    saved = storage.put(f"projects/{pid}/assets", name, data, file.content_type)
    row = get_store().insert("studio_assets", {"project_id": pid, "kind": kind, "filename": name, "key": saved["key"],
                                                "size": saved["size"], "permission": permission,
                                                "license": license_note, "uploaded_by": actor})
    audit(actor, "asset.uploaded", "studio_assets", row["id"], {"kind": kind, "permission": permission})
    return row


class CharacterIn(BaseModel):
    name: str
    description: str
    prompt: str
    image_url: str | None = None


@app.post("/api/projects/{pid}/characters")
def add_character(pid: str, body: CharacterIn, role: str = Depends(require_user)):
    return production.add_character_ref(pid, body.name, body.description, body.prompt, body.image_url, role)


class CtaIn(BaseModel):
    cta: str | None = None


@app.post("/api/projects/{pid}/assemble")
def assemble(pid: str, body: CtaIn, role: str = Depends(require_user)):
    return production.assemble_project(pid, role, body.cta)


class QaIn(BaseModel):
    manual: dict[str, bool] = {}


@app.post("/api/projects/{pid}/qa")
def qa(pid: str, body: QaIn, role: str = Depends(require_founder)):
    return production.qa_check(pid, body.manual, role)


@app.post("/api/projects/{pid}/deliver")
def deliver(pid: str, role: str = Depends(require_founder)):
    return production.deliver(pid, role)


class OverrunIn(BaseModel):
    new_budget_usd: float = Field(gt=0)
    reason: str


@app.post("/api/projects/{pid}/budget-overrun")
def overrun(pid: str, body: OverrunIn, role: str = Depends(require_user)):
    return production.request_budget_overrun(pid, body.new_budget_usd, body.reason, role)


@app.post("/api/projects/{pid}/publish")
def publish(pid: str, role: str = Depends(require_user)):
    return sales.request_publish(pid, role)


@app.get("/api/files")
def file_link(key: str, _: str = Depends(require_user)):
    return {"url": storage.signed_url(key, 3600)}


# ─── Finance, catalog, settings, integrations ──────────────────────────────
@app.get("/api/finance")
def api_finance(_: str = Depends(require_user)):
    return {"overview": finance.overview(), "projects": finance.project_margins(), "packages": finance.by_package(),
            "unit": finance.unit_economics(), "outstanding": finance.outstanding(),
            "ledger": get_store().list("studio_ledger", limit=200)}


class LedgerIn(BaseModel):
    kind: str
    amount_usd: float = Field(gt=0)
    description: str = Field(min_length=2, max_length=300)
    project_id: str | None = None


@app.post("/api/ledger")
def add_ledger(body: LedgerIn, role: str = Depends(require_founder)):
    if body.kind not in ("cost_subscription", "cost_other", "cost_generation", "cost_voice", "cost_leads"):
        raise HTTPException(400, "Manual entries are for costs; revenue comes from verified payments.")
    row = record_ledger(body.kind, body.amount_usd, description=body.description, project_id=body.project_id,
                        source=f"manual:{role}")
    audit(role, "ledger.manual", "studio_ledger", row["id"], {"kind": body.kind, "amount": body.amount_usd})
    return row


class SpendRequestIn(BaseModel):
    vendor: str = Field(min_length=1, max_length=120)
    description: str = Field(min_length=1, max_length=1000)
    amount_usd: float = Field(gt=0, le=100000)
    recurring: bool = True


@app.post("/api/spend-requests")
def spend_request(body: SpendRequestIn, role: str = Depends(require_user)):
    """Queue a new subscription or credit purchase for founder approval. The studio never buys
    anything itself: after approval the founder purchases it with the vendor and the cost is
    recorded in the ledger (POST /api/ledger, kind cost_subscription)."""
    from .core import request_approval
    from .db import new_id
    rid = new_id()
    row = request_approval("new_subscription",
                           f"{body.vendor}: {body.description}" + (" (monthly)" if body.recurring else ""),
                           entity="spend_request", entity_id=rid, requested_by=role, amount_usd=body.amount_usd,
                           payload=body.model_dump())
    audit(role, "spend.requested", "studio_approvals", row["id"], body.model_dump())
    return row


@app.get("/api/catalog")
def api_catalog(_: str = Depends(require_user)):
    return {"packages": packages(active_only=False), "upgrades": upgrades(active_only=False)}


PKG_FIELDS = {"name", "price_usd", "duration_seconds", "revisions", "turnaround_days", "deliverables", "formats",
              "production_budget_pct", "target_margin_pct", "active", "includes_voiceover", "includes_subtitles",
              "includes_storyboard", "sort"}
UPG_FIELDS = {"name", "price_usd", "unit", "description", "active"}


@app.patch("/api/catalog/{kind}/{item_id}")
def patch_catalog(kind: str, item_id: str, body: dict[str, Any], role: str = Depends(require_founder)):
    table, allowed = {"packages": ("studio_packages", PKG_FIELDS), "upgrades": ("studio_upgrades", UPG_FIELDS)}[kind]
    patch = {k: v for k, v in body.items() if k in allowed}
    if "price_usd" in patch and float(patch["price_usd"]) <= 0:
        raise HTTPException(400, "Price must be positive")
    row = get_store().update(table, item_id, {**patch, "woo_synced": False})
    audit(role, "catalog.updated", table, item_id, patch)
    return row


@app.post("/api/catalog/sync")
def sync_catalog(role: str = Depends(require_founder)):
    store = get_store()
    results = []
    for kind, table, rows in (("package", "studio_packages", packages(False)), ("upgrade", "studio_upgrades", upgrades(False))):
        for item in rows:
            prod = woocommerce.upsert_product(item, kind)
            store.update(table, item["id"], {"woo_product_id": prod["id"], "woo_synced": True, "woo_permalink": prod.get("permalink")})
            results.append({"id": item["id"], "woo_product_id": prod["id"]})
    audit(role, "catalog.synced", detail={"count": len(results)})
    return results


SETTING_KEYS = {"monthly_operating_budget_usd": float, "qualify_threshold": int, "outreach_daily_cap": int,
                "outreach_cooling_days": int, "outreach_max_follow_ups": int, "payment_fee_pct": float,
                "payment_fee_fixed_usd": float, "places_cost_per_request_usd": float}


@app.get("/api/settings")
def api_settings(_: str = Depends(require_user)):
    vals = {k: get_setting(k) for k in SETTING_KEYS}
    vals["monthly_operating_budget_usd"] = operating_budget()
    return {"values": vals, "workflow": director.config(), "rates": rates()}


@app.put("/api/settings")
def put_settings(body: dict[str, Any], role: str = Depends(require_founder)):
    for k, cast in SETTING_KEYS.items():
        if k in body and body[k] not in (None, ""):
            v = cast(body[k])
            if v < 0:
                raise HTTPException(400, f"{k} must be non-negative")
            put_setting(k, v)
    if "workflow" in body:
        director.save_config(body["workflow"])
    if "rates" in body:
        put_setting("production_rates", {k: (None if v in (None, "") else float(v)) for k, v in body["rates"].items()
                                         if k in rates()})
    audit(role, "settings.updated", detail={"keys": list(body.keys())})
    return api_settings(role)


@app.get("/api/integrations")
def integrations(_: str = Depends(require_user)):
    f = get_settings().integration_flags()
    return [
        {"name": "Claude (Anthropic API)", "key": "claude", "connected": f["claude"], "mode": "api",
         "used_for": "Concepts, outreach drafts, replies, briefs, scripts, storyboards, web research"},
        {"name": "Supabase", "key": "supabase", "connected": f["supabase"], "mode": "api",
         "used_for": "Database and private file storage (local SQLite/disk when not configured)"},
        {"name": "Google Places", "key": "google_places", "connected": f["google_places"], "mode": "api",
         "used_for": "Business discovery"},
        {"name": "WooCommerce + Stripe", "key": "woocommerce", "connected": f["woocommerce"] and f["woocommerce_webhook"],
         "mode": "api", "used_for": "Products, checkout, verified payments, refunds, coupons"},
        {"name": "Gmail", "key": "gmail", "connected": f["gmail"], "mode": "api",
         "used_for": "Sending approved outreach (manual send otherwise)"},
        {"name": "ElevenLabs", "key": "elevenlabs", "connected": elevenlabs_available(), "mode": "api",
         "used_for": "Licensed voiceover"},
        {"name": "Higgsfield", "key": "higgsfield", "connected": False, "mode": "manual",
         "used_for": "Image/video generation — run approved jobs via Claude Code's Higgsfield MCP, then register results"},
        {"name": "OpenArt", "key": "openart", "connected": False, "mode": "manual",
         "used_for": "Character development — manual workflow, register results"},
        {"name": "Grok / xAI", "key": "grok", "connected": False, "mode": "unavailable",
         "used_for": "Not connected; Claude web research and Google Places cover discovery"},
        {"name": "FFmpeg", "key": "ffmpeg", "connected": _ffmpeg_ok(), "mode": "local",
         "used_for": "Assembly, subtitles, mixing, loudness, exports"},
        {"name": "Physical postal address", "key": "postal_address", "connected": f["postal_address"], "mode": "config",
         "used_for": "Required in every commercial email (CAN-SPAM)"},
    ]


def _ffmpeg_ok() -> bool:
    import shutil
    return bool(shutil.which(get_settings().ffmpeg_bin))


@app.post("/api/integrations/{key}/test")
def test_integration(key: str, _: str = Depends(require_founder)):
    """Free, read-only connection checks."""
    import httpx
    s = get_settings()
    try:
        if key == "claude":
            import anthropic
            anthropic.Anthropic(api_key=s.anthropic_api_key).models.retrieve(s.anthropic_model)
        elif key == "woocommerce":
            with woocommerce._client() as c:
                r = c.get("/products", params={"per_page": 1})
                r.raise_for_status()
        elif key == "gmail":
            with httpx.Client(timeout=20) as c:
                gmail._token(c)
        elif key == "supabase":
            get_store().list("studio_settings", limit=1)
        else:
            raise HTTPException(400, "No free test available for this integration")
    except HTTPException:
        raise
    except Exception as e:
        return {"ok": False, "error": str(e)[:300]}
    return {"ok": True}


@app.get("/api/audit")
def api_audit(_: str = Depends(require_founder)):
    return get_store().list("studio_audit", limit=300)


@app.post("/api/workflow/run")
def run_workflow(role: str = Depends(require_founder)):
    return director.run_daily(role, force=True)


@app.post("/api/cron/daily")
def cron_daily(_: None = Depends(require_cron)):
    return director.run_daily("director")


# ─── Public API (WordPress plugin, website) ────────────────────────────────
@app.get("/api/public/catalog")
def public_catalog():
    s = get_settings()
    strip = lambda d, keys: {k: v for k, v in d.items() if k in keys}
    pk = {"id", "name", "price_usd", "billing", "duration_seconds", "revisions", "deliverables", "formats",
          "turnaround_days", "woo_product_id"}
    up = {"id", "name", "price_usd", "unit", "description", "woo_product_id"}
    return {"studio": s.studio_name, "packages": [strip(p, pk) for p in packages()],
            "upgrades": [strip(u, up) for u in upgrades()],
            "industries": {k: v["label"] for k, v in INDUSTRIES.items()}}


class ConceptRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    business_name: str = Field(min_length=1, max_length=200)
    website: str | None = Field(None, max_length=300)
    phone: str | None = Field(None, max_length=40)
    industry: str | None = None
    city: str | None = Field(None, max_length=120)
    message: str = Field("", max_length=4000)
    consent: bool
    company_fax: str | None = None  # honeypot; humans leave it empty


@app.post("/api/public/concept-request")
def concept_request(body: ConceptRequest, request: Request, _: None = Depends(require_plugin)):
    rate_limit(f"concept:{body.email}", 3, 3600)
    if body.company_fax:
        return {"ok": True}  # silently drop bots
    if not body.consent:
        raise HTTPException(400, "Consent is required so we can reply.")
    inq = sales.record_inquiry(body.model_dump(exclude={"company_fax"}))
    return {"ok": True, "id": inq["id"]}


@app.get("/api/public/project-status")
def public_status(token: str, request: Request):
    rate_limit(f"status:{_ip(request)}", 30)
    proj = _project_for_token(token)
    return {"title": proj["title"], "stage": proj["stage"], "stage_label": PRODUCTION_STAGE_LABELS[proj["stage"]],
            "stages": [{"id": s, "label": PRODUCTION_STAGE_LABELS[s]} for s in PRODUCTION_STAGES]}


# ─── Webhooks ──────────────────────────────────────────────────────────────
@app.post("/webhooks/woocommerce")
async def woo_webhook(request: Request):
    raw = await request.body()
    # WooCommerce sends a ping with form-encoded webhook_id when the webhook is created.
    if request.headers.get("x-wc-webhook-topic") is None and raw.startswith(b"webhook_id="):
        return {"ok": True}
    if not woocommerce.verify_signature(raw, request.headers.get("x-wc-webhook-signature")):
        audit("webhook", "woo.signature_invalid", detail={"ip": _ip(request)})
        raise HTTPException(401, "Invalid signature")
    import json
    data = json.loads(raw or b"{}")
    order_id = data.get("id")
    if not order_id or not str(request.headers.get("x-wc-webhook-topic", "")).startswith("order."):
        return {"ok": True, "ignored": True}
    result = sales.process_woo_order(order_id)
    audit("webhook", "woo.order", "woo_order", str(order_id), result)
    return result


# ─── Customer-facing pages ─────────────────────────────────────────────────
def _page(title: str, body: str) -> HTMLResponse:
    s = get_settings()
    return HTMLResponse(f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>{html.escape(title)} · {html.escape(s.studio_name)}</title><link rel="stylesheet" href="/static/portal/portal.css">
</head><body><main class="page">{body}</main></body></html>""")


@app.get("/u/{token}", response_class=HTMLResponse)
def unsubscribe_page(token: str):
    if not auth.unsign(token):
        return _page("Unsubscribe", "<h1>Link not recognised</h1><p>Reply to the email with “unsubscribe” and we'll remove you.</p>")
    return _page("Unsubscribe", f"""<h1>Unsubscribe</h1><p>Stop all emails from us to this address?</p>
<form method="post" action="/u/{html.escape(token)}"><button class="btn">Unsubscribe</button></form>""")


@app.post("/u/{token}", response_class=HTMLResponse)
def unsubscribe_post(token: str):
    res = outreach.unsubscribe(token)
    if not res:
        return _page("Unsubscribe", "<h1>Link not recognised</h1>")
    return _page("Unsubscribed", "<h1>You're unsubscribed</h1><p>We won't email you again.</p>")


@app.get("/preview/{token}", response_class=HTMLResponse)
def preview_page(token: str, request: Request):
    rate_limit(f"preview:{_ip(request)}", 30)
    d = outreach.preview_for_token(token)
    if not d:
        raise HTTPException(404, "Not found")
    e = html.escape
    concepts = "".join(f"<article class='card'><h3>{e(c['title'])}</h3><p>{e(c['logline'])}</p>"
                       f"<p class='muted'>{e(c.get('visual_style', ''))}</p></article>" for c in d["concepts"])
    frames = ""
    if d.get("demo"):
        frames = "<h2>Storyboard sketch</h2><ol class='frames'>" + "".join(
            f"<li><strong>{e(f['description'])}</strong><br><span class='muted'>{e(f.get('on_screen_text', ''))}</span></li>"
            for f in d["demo"]["frames"]) + f"</ol><p><em>{e(d['demo']['script'])}</em></p>"
    imgs = "".join(f"<img class='preview' src='{e(u)}' alt='Watermarked concept frame'>" for u in d["images"])
    return _page("Your concept", f"""<p class="eyebrow">Private preview for {e(d['business_name'])}</p>
<h1>Animation ideas for {e(d['business_name'])}</h1><div class="grid">{concepts}</div>{frames}{imgs}
<p class="muted">Speculative concept for discussion only — not published anywhere. Artwork is watermarked.</p>""")


@app.get("/proposal/{token}", response_class=HTMLResponse)
def proposal_page(token: str, request: Request):
    rate_limit(f"proposal:{_ip(request)}", 30)
    d = sales.proposal_for_token(token)
    if not d:
        raise HTTPException(404, "Not found")
    e = html.escape
    items = "".join(f"<li>{e(x)}</li>" for x in d["package"]["deliverables"])
    ups = "".join(f"<li>{e(u['name'])} — ${u['price_usd']:,.0f}</li>" for u in d["upgrades"])
    pay = (f"<a class='btn' href='{e(d['checkout_url'])}'>Secure checkout</a>" if d["checkout_url"]
           else "<p class='muted'>Checkout link coming shortly.</p>")
    disc = f"<p>Discount: −${d['discount_usd']:,.2f}</p>" if d["discount_usd"] else ""
    return _page("Proposal", f"""<p class="eyebrow">Proposal for {e(d['business_name'])}</p>
<h1>{e(d['package']['name'])} — {d['package']['duration_seconds']}-second animation</h1><ul>{items}</ul>
{'<h3>Add-ons</h3><ul>' + ups + '</ul>' if ups else ''}{disc}<p class="total">Total: ${d['total_usd']:,.2f}</p>
{('<p>' + e(d['notes']) + '</p>') if d['notes'] else ''}<p class="muted">Valid until {e(d['valid_until'])}. Production
starts after payment. Revisions and refunds follow our published policies.</p>{pay}""")


def _project_for_token(token: str) -> dict:
    for p in get_store().list("studio_projects", {"portal_token_hash": auth.hash_token(token)}):
        return p
    raise HTTPException(404, "Project not found")


@app.get("/portal/{token}", response_class=HTMLResponse)
def portal_page(token: str):
    _project_for_token(token)
    return HTMLResponse((WEB / "portal" / "index.html").read_text())


@app.get("/api/portal/{token}")
def portal_data(token: str, request: Request):
    rate_limit(f"portal:{_ip(request)}", 60)
    p = _project_for_token(token)
    store = get_store()
    sb = production._doc(p["id"], "storyboard")
    cuts = store.list("studio_documents", {"project_id": p["id"], "kind": "cut"})
    cut = cuts[0] if cuts and cuts[0].get("qa_passed") else None
    pkg = store.get("studio_packages", p["package_id"]) or {}
    return {
        "title": p["title"], "stage": p["stage"], "package": pkg.get("name"), "duration": p["duration_seconds"],
        "stages": [{"id": s, "label": PRODUCTION_STAGE_LABELS[s]} for s in PRODUCTION_STAGES],
        "onboarding_open": p["stage"] in ("onboarding", "payment_verified"),
        "formats_available": list(pkg.get("formats", [])), "extra_formats": p.get("extra_formats", 0),
        "assets": [{"kind": a["kind"], "filename": a["filename"]} for a in store.list("studio_assets", {"project_id": p["id"]})
                   if a["kind"] != "character_ref"],
        "storyboard": sb["content"] if sb and sb["status"] == "approved" and p.get("includes_storyboard") else None,
        "storyboard_decided": bool(sb and sb.get("client_decided_at")),
        "review": {fmt: storage.signed_url(k, 6 * 3600) for fmt, k in cut["content"]["deliverables"].items()}
                  if cut and p["stage"] in ("client_review", "delivery") else None,
        "revisions_allowed": p.get("revisions_allowed", 0), "revisions_used": p.get("revisions_used", 0),
        "portfolio_permission": p.get("portfolio_permission"),
    }


@app.post("/api/portal/{token}/onboarding")
def portal_onboarding(token: str, body: dict[str, Any], request: Request):
    rate_limit(f"portal-w:{_ip(request)}", 20)
    p = _project_for_token(token)
    production.submit_onboarding(p["id"], body.get("answers", {}), permissions_confirmed=bool(body.get("permissions_confirmed")),
                                 formats=list(body.get("formats", [])))
    return {"ok": True}


@app.post("/api/portal/{token}/assets")
async def portal_upload(token: str, request: Request, kind: str = Form(...), file: UploadFile = File(...)):
    rate_limit(f"portal-up:{_ip(request)}", 40, 3600)
    p = _project_for_token(token)
    if p["stage"] not in ("onboarding", "payment_verified", "script"):
        raise HTTPException(409, "Uploads are closed for this project — reply to your project email to send more.")
    if kind not in ("logo", "brand_guidelines", "product_photo", "other"):
        raise HTTPException(400, "Unknown asset type")
    return await _store_asset(p["id"], kind, "customer_authorized", "Uploaded by customer via portal", file, "customer")


class StoryboardDecision(BaseModel):
    approve: bool
    notes: str = Field("", max_length=4000)


@app.post("/api/portal/{token}/storyboard")
def portal_storyboard(token: str, body: StoryboardDecision):
    p = _project_for_token(token)
    production.client_approve_storyboard(p["id"], body.approve, body.notes)
    return {"ok": True}


class RevisionIn(BaseModel):
    notes: str = Field(min_length=5, max_length=4000)


@app.post("/api/portal/{token}/revision")
def portal_revision(token: str, body: RevisionIn):
    p = _project_for_token(token)
    return sales.request_revision(p["id"], body.notes, "customer")


class PortfolioIn(BaseModel):
    granted: bool


@app.post("/api/portal/{token}/portfolio")
def portal_portfolio(token: str, body: PortfolioIn):
    p = _project_for_token(token)
    sales.set_portfolio_permission(p["id"], body.granted, "customer")
    return {"ok": True}


@app.get("/media/{signed}")
def media(signed: str):
    data = auth.unsign(signed)
    if not data:
        raise HTTPException(404, "Link expired")
    return FileResponse(storage.local_path(data["k"]))


# ─── Static ────────────────────────────────────────────────────────────────
@app.get("/healthz")
def healthz():
    return {"ok": True}


@app.get("/")
def root():
    return RedirectResponse("/admin")


@app.get("/admin")
def admin():
    return FileResponse(WEB / "admin" / "index.html")


app.mount("/static", StaticFiles(directory=WEB), name="static")
