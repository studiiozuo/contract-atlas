"""REST API + server-sent events for the dashboard. Run: uvicorn ipradar.api:app --port 8000"""
from __future__ import annotations

import asyncio
import json
import re
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal, Optional

from fastapi import Body, Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import agents as ag
from . import services as sv
from . import settings_store
from .config import ANTHROPIC_MODEL, CORS_ORIGINS, EMBEDDED_WORKER, GOOGLE_BOOKS_API_KEY, OFFLINE, YOUTUBE_API_KEY
from .connectors import catalogs, gutenberg
from .db import SessionLocal, get_db, init_db
from .engines import copyright as cr
from .engines import finance, llm, scoring
from .events import emit
from .models import (ActivityLog, AgentTask, Approval, Character, Collection, CopyrightFinding, Episode, FinancialProjection, Franchise,
                     IPScore, ProductionAsset, ResearchEvidence, Season, SourceDocument, Story, ToolCallLog)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    from .seed import ensure_jurisdiction_rules
    with SessionLocal() as s:
        ensure_jurisdiction_rules(s)
        s.commit()
    if EMBEDDED_WORKER:
        ag.WORKER.start()
    yield
    ag.WORKER.stop()


app = FastAPI(title="Public Domain IP Radar", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])


def tool_or_400(s: Session, name: str, args: dict, caller: str = "human") -> dict:
    out = sv.call_tool(s, name, args, caller=caller)
    s.commit()
    if not out["ok"]:
        raise HTTPException(400, out["error"])
    return out["result"]


def enqueue_or_400(s: Session, task_type: str, target_type=None, target_id=None, params=None, priority=3, force=True) -> dict:
    try:
        t = ag.enqueue(s, task_type, target_type, target_id, params, priority=priority, requested_by="human", force=force)
    except ag.TaskRejected as e:
        raise HTTPException(400, str(e))
    s.commit()
    return {"queued": True, "task": ag.task_dict(t)}


# --------------------------------------------------------------------------------------- health

@app.get("/api/health")
def health(s: Session = Depends(get_db)):
    return {"ok": True, "worker": {"embedded": EMBEDDED_WORKER, "heartbeat": ag.WORKER.heartbeat},
            "stories": s.scalar(select(func.count(Story.id))), "offline": OFFLINE, "today": date.today().isoformat()}


# --------------------------------------------------------------------------------------- dashboard

@app.get("/api/dashboard")
def dashboard(s: Session = Depends(get_db)):
    count = lambda *w: s.scalar(select(func.count(Story.id)).where(*w)) or 0   # noqa: E731
    by_status = dict(s.execute(select(Story.copyright_status, func.count(Story.id)).group_by(Story.copyright_status)).all())
    spend = sv.llm_spend_this_month(s)
    fa = settings_store.get(s, "financial_assumptions")
    eps_done = s.scalar(select(func.count(Episode.id)).where(Episode.status.in_(("rendered", "qc_passed", "distribution_approved")))) or 0
    eps_scripted = sum(1 for (sc,) in s.execute(select(Episode.script)) if sc)
    fm = finance.model(fa)
    stats = ag.agent_stats(s)
    top = s.scalars(select(Story).where(Story.copyright_status == "GREEN", Story.overall_score.is_not(None))
                    .order_by(Story.overall_score.desc()).limit(6)).all()
    cats: dict[str, int] = {}
    for (c,) in s.execute(select(Story.categories)):
        for k in c or []:
            cats[k] = cats.get(k, 0) + 1
    recent = s.scalars(select(ActivityLog).order_by(ActivityLog.id.desc()).limit(12)).all()
    return {
        "kpis": {
            "stories_discovered": count(),
            "research_cleared": by_status.get("GREEN", 0),
            "needs_copyright_review": by_status.get("YELLOW", 0) + by_status.get("GREY", 0),
            "restricted": by_status.get("RED", 0),
            "rated_above_90": count(Story.overall_score > 90),
            "rated_above_80": count(Story.overall_score > 80),
            "approved_franchises": count(Story.approval_state == "approved"),
            "franchises": s.scalar(select(func.count(Franchise.id))) or 0,
            "seasons_in_development": s.scalar(select(func.count(Season.id)).where(Season.status != "complete")) or 0,
            "episodes_scripted": eps_scripted,
            "episodes_completed": eps_done,
            "production_expenses_logged": round(spend, 2),
            "production_expenses_note": "Logged spend = metered LLM usage this month. Render costs are recorded when you mark episodes rendered.",
            "est_season_direct_cost": fm["season"]["direct_cost"],
            "revenue_scenarios": {k: v["total_revenue"] for k, v in fm["scenarios"].items()},
            "booked_revenue": fm["booked"]["revenue"],
            "active_agents": sum(1 for a in stats if a["status"] in ("working", "queued")),
            "pending_approvals": s.scalar(select(func.count(Approval.id)).where(Approval.decision == "submitted")) or 0,
            "demo_records": count(Story.is_demo.is_(True)),
        },
        "status_breakdown": by_status,
        "categories": cats,
        "top": [sv.story_dict(s, t) for t in top],
        "agents": [{k: a[k] for k in ("code", "name", "status", "completed", "failures", "queued")} for a in stats],
        "activity": [_act(a) for a in recent],
        "scanner": settings_store.get(s, "scanner"),
        "pipeline": dict(s.execute(select(Story.pipeline_stage, func.count(Story.id)).group_by(Story.pipeline_stage)).all()),
    }


def _act(a: ActivityLog) -> dict:
    return {"id": a.id, "ts": a.ts.isoformat(), "level": a.level, "agent": a.agent_code, "type": a.event_type, "message": a.message, "data": a.data}


# --------------------------------------------------------------------------------------- stories

PRESETS = {
    "highest_rated": "Highest-rated", "lowest_cost": "Lowest production cost", "recent_pd": "Recently entered public domain",
    "upcoming_pd": "Upcoming public domain releases", "merch": "Strongest merchandise", "franchise": "Highest franchise potential",
    "underutilized": "Underutilized", "adult": "Adult animation", "children": "Children", "short_form": "Short-form",
}


@app.get("/api/stories")
def list_stories(s: Session = Depends(get_db), q: Optional[str] = None, status: Optional[str] = None, category: Optional[str] = None,
                 preset: Optional[str] = None, min_score: Optional[float] = None, max_cost: Optional[float] = None,
                 year_from: Optional[int] = None, year_to: Optional[int] = None, audience: Optional[str] = None,
                 watchlist: bool = False, collection_id: Optional[int] = None, approval: Optional[str] = None,
                 sort: str = "overall_score", order: Literal["asc", "desc"] = "desc", page: int = Query(1, ge=1),
                 page_size: int = Query(25, ge=1, le=500)):
    stmt = select(Story)
    if q:
        like = f"%{q}%"
        stmt = stmt.outerjoin(Story.author).where(or_(Story.title.ilike(like), Story.synopsis.ilike(like), sv.Author.name.ilike(like)))
    if status:
        stmt = stmt.where(Story.copyright_status.in_(status.split(",")))
    if min_score is not None:
        stmt = stmt.where(Story.overall_score >= min_score)
    if max_cost is not None:
        stmt = stmt.where(Story.est_production_cost <= max_cost)
    if year_from:
        stmt = stmt.where(Story.original_pub_year >= year_from)
    if year_to:
        stmt = stmt.where(Story.original_pub_year <= year_to)
    if watchlist:
        stmt = stmt.where(Story.watchlist.is_(True))
    if approval:
        stmt = stmt.where(Story.approval_state == approval)
    cutoff = cr.us_cutoff_year(date.today())
    if preset == "recent_pd":
        stmt = stmt.where(Story.original_pub_year.between(cutoff - 4, cutoff))
    elif preset == "upcoming_pd":
        stmt = stmt.where(Story.original_pub_year.between(cutoff + 1, cutoff + 5))
    elif preset == "underutilized":
        stmt = stmt.where(Story.saturation == "low", Story.overall_score >= 60)
    elif preset in ("highest_rated", "lowest_cost", "merch", "franchise"):
        stmt = stmt.where(Story.overall_score.is_not(None))
    rows = list(s.scalars(stmt))
    if category:
        rows = [r for r in rows if category in (r.categories or [])]
    if audience or preset in ("adult", "children", "short_form"):
        aud = audience or preset
        rows = [r for r in rows if aud in (r.audiences or [])]
    if collection_id:
        col = s.get(Collection, collection_id)
        ids = set(col.story_ids if col else [])
        rows = [r for r in rows if r.id in ids]
    key = {"highest_rated": "overall_score", "lowest_cost": "est_production_cost", "merch": "merch_potential",
           "franchise": "franchise_potential", "upcoming_pd": "original_pub_year"}.get(preset or "", sort)
    direction = "asc" if preset in ("lowest_cost", "upcoming_pd") else order
    valid = {"overall_score", "title", "original_pub_year", "est_production_cost", "merch_potential", "franchise_potential", "discovered_at",
             "copyright_status"}
    if key not in valid:
        raise HTTPException(400, f"sort must be one of {sorted(valid)}")
    none_last = [r for r in rows if getattr(r, key) is None]
    have = sorted([r for r in rows if getattr(r, key) is not None], key=lambda r: getattr(r, key), reverse=direction == "desc")
    rows = have + none_last
    total = len(rows)
    sl = rows[(page - 1) * page_size: page * page_size]
    return {"total": total, "page": page, "page_size": page_size, "items": [sv.story_dict(s, r) for r in sl], "presets": PRESETS,
            "categories": gutenberg.CATEGORIES}


class ManualAdd(BaseModel):
    gutenberg_id: int = Field(..., ge=1)


@app.post("/api/stories")
def add_story(body: ManualAdd, s: Session = Depends(get_db)):
    try:
        c = gutenberg.lookup(str(body.gutenberg_id))
    except sv.ConnectorError as e:
        raise HTTPException(400, str(e))
    st, created = sv.ingest_candidate(s, c)
    s.commit()
    if created:
        ag.enqueue(s, "research_copyright", "story", st.id, requested_by="human", priority=2)
        s.commit()
    return {"story_id": st.id, "created": created}


@app.get("/api/stories/{story_id}")
def story_profile(story_id: int, s: Session = Depends(get_db)):
    st = s.get(Story, story_id)
    if not st:
        raise HTTPException(404, "Story not found")
    f = sv.latest_finding(s, st.id)
    others = {}
    for o in s.scalars(select(CopyrightFinding).where(CopyrightFinding.story_id == st.id, CopyrightFinding.jurisdiction != "US")
                       .order_by(CopyrightFinding.id)):
        others[o.jurisdiction] = {"status": o.status, "confidence": o.confidence, "as_of": o.as_of}
    sc = sv.latest_score(s, st.id)
    fr = s.scalars(select(Franchise).where(Franchise.story_id == st.id)).first()
    ev = s.scalars(select(ResearchEvidence).where(ResearchEvidence.story_id == st.id).order_by(ResearchEvidence.id)).all()
    docs = s.scalars(select(SourceDocument).where(SourceDocument.story_id == st.id).order_by(SourceDocument.id.desc())).all()
    tasks = s.scalars(select(AgentTask).where(AgentTask.target_type == "story", AgentTask.target_id == st.id).order_by(AgentTask.id.desc()).limit(20)).all()
    apps = s.scalars(select(Approval).where(Approval.target_type == "story", Approval.target_id == st.id).order_by(Approval.id.desc())).all()
    fa = settings_store.get(s, "financial_assumptions")
    mult = scoring.complexity_multiplier(st.categories)
    eps = fa["episodes_per_season"]
    return {
        "story": sv.story_dict(s, st, full=True),
        "copyright": {"finding": _finding(f), "other_jurisdictions": others, "disclaimer": cr.DISCLAIMER,
                      "history": [_finding(x, brief=True) for x in s.scalars(select(CopyrightFinding).where(CopyrightFinding.story_id == st.id).order_by(CopyrightFinding.id.desc()).limit(10))]},
        "score": _score(sc),
        "evidence": [{"id": e.id, "kind": e.kind, "claim": e.claim, "value": e.value, "source": e.source_name, "url": e.source_url,
                      "confidence": e.confidence, "retrieved_at": e.retrieved_at.isoformat()} for e in ev],
        "source_documents": [{"id": d.id, "url": d.url, "fmt": d.fmt, "chars": d.char_count, "excerpt": d.excerpt, "terms": d.terms_note,
                              "fetched_at": d.fetched_at.isoformat()} for d in docs],
        "franchise": _franchise_brief(fr) if fr else None,
        "tasks": [ag.task_dict(t) for t in tasks],
        "approvals": [{"id": a.id, "gate": a.gate, "decision": a.decision, "reason": a.reason, "by": a.decided_by, "at": a.created_at.isoformat()} for a in apps],
        "financial": {"episodes": eps, "complexity_multiplier": mult,
                      "direct_cost_per_season": round(eps * fa["cost_per_episode"] * mult, 2),
                      "labor_hours_per_season": eps * fa["labor_hours_per_episode"],
                      "client_equivalent_value": eps * fa["client_revenue_per_episode"],
                      "scenarios": {k: {"total_revenue": v["total_revenue"], "profit_before_salary": v["profit_before_salary"]}
                                    for k, v in finance.model(fa)["scenarios"].items()},
                      "note": "Studio-level scenarios; per-title revenue cannot be measured before release."},
        "references": catalogs.REFERENCE_RESOURCES + [{"name": "Standard Ebooks (search)", "url": catalogs.standard_ebooks_link(st.title)}],
        "gates": {"can_approve": st.copyright_status == "GREEN", "production_unlocked": st.copyright_status == "GREEN" and st.approval_state == "approved"},
    }


def _finding(f: Optional[CopyrightFinding], brief: bool = False) -> Optional[dict]:
    if not f:
        return None
    d = {"id": f.id, "jurisdiction": f.jurisdiction, "status": f.status, "confidence": f.confidence, "summary": f.summary,
         "as_of": f.as_of, "determined_by": f.determined_by, "human_reviewed": f.human_reviewed, "created_at": f.created_at.isoformat()}
    if not brief:
        d["checks"] = [c for c in f.checks if not c["factor"].startswith("_")]
        d["territories"] = next((c["detail"] for c in f.checks if c["factor"] == "_territories"), {})
        d["expires_note"] = f.expires_note
        d["rule_version"] = f.rule_version
    return d


def _score(sc: Optional[IPScore]) -> Optional[dict]:
    if not sc:
        return None
    return {"total": sc.total, "dimensions": sc.dimensions, "weights": sc.weights, "provisional": sc.provisional, "eligible": sc.eligible,
            "ineligible_reason": sc.ineligible_reason, "research_date": sc.research_date.isoformat()}


def _franchise_brief(fr: Franchise) -> dict:
    return {"id": fr.id, "name": fr.name, "status": fr.status, "generated_by": fr.generated_by, "is_demo": fr.is_demo, "characters": len(fr.characters),
            "seasons": [{"id": se.id, "number": se.number, "title": se.title, "episodes": len(se.episodes), "status": se.status} for se in fr.seasons]}


class ActionBody(BaseModel):
    reason: Optional[str] = None
    jurisdiction: Optional[str] = None
    episodes: Optional[int] = None


STORY_ACTIONS = ["approve", "reject", "request_research", "watchlist", "research", "research_all_jurisdictions", "analyze_demand",
                 "score", "fetch_source", "generate_franchise_bible", "generate_character_designs", "generate_season_outline",
                 "generate_pilot_episode", "send_to_production", "submit_for_approval"]


@app.post("/api/stories/{story_id}/actions/{action}")
def story_action(story_id: int, action: str, body: ActionBody = Body(default_factory=ActionBody), s: Session = Depends(get_db)):
    st = s.get(Story, story_id)
    if not st:
        raise HTTPException(404, "Story not found")
    if action not in STORY_ACTIONS:
        raise HTTPException(400, f"Unknown action. Valid: {STORY_ACTIONS}")
    try:
        if action in ("approve", "reject", "request_research"):
            res = sv.decide_ip(s, st.id, {"approve": "approved", "reject": "rejected", "request_research": "needs_research"}[action], body.reason)
            if action == "request_research":
                ag.enqueue(s, "research_copyright", "story", st.id, requested_by="human", priority=2, force=True)
            s.commit()
            return res
        if action == "watchlist":
            st.watchlist = not st.watchlist
            s.commit()
            return {"story_id": st.id, "watchlist": st.watchlist}
        if action == "submit_for_approval":
            return tool_or_400(s, "submit_for_approval", {"target_type": "story", "target_id": st.id, "gate": "ip", "note": body.reason})
        if action == "research":
            return enqueue_or_400(s, "research_copyright", "story", st.id, {"jurisdiction": body.jurisdiction} if body.jurisdiction else None, 2)
        if action == "research_all_jurisdictions":
            out = [enqueue_or_400(s, "research_copyright", "story", st.id, {"jurisdiction": j}, 3) for j in cr.JURISDICTIONS]
            return {"queued": len(out)}
        if action in ("analyze_demand", "score", "fetch_source"):
            return enqueue_or_400(s, action, "story", st.id, None, 2)
        # Production actions: gate checked here for an immediate answer, and again inside the tools.
        sv.require_production_clearance(s, st)
        fr = s.scalars(select(Franchise).where(Franchise.story_id == st.id)).first()
        if action == "generate_franchise_bible":
            return enqueue_or_400(s, "franchise_bible", "story", st.id, None, 2)
        if not fr:
            raise HTTPException(400, "Generate the franchise bible first.")
        if action == "generate_character_designs":
            return enqueue_or_400(s, "character_bible", "franchise", fr.id, None, 2)
        if action == "generate_season_outline":
            return enqueue_or_400(s, "season_outline", "franchise", fr.id, {"episodes": body.episodes or settings_store.get(s, "production")["episodes_per_season"]}, 2)
        se = fr.seasons[0] if fr.seasons else None
        if not se or not se.episodes:
            raise HTTPException(400, "Generate the season outline first.")
        if action == "generate_pilot_episode":
            return enqueue_or_400(s, "episode_script", "episode", se.episodes[0].id, None, 1)
        if action == "send_to_production":
            return tool_or_400(s, "submit_for_approval", {"target_type": "season", "target_id": se.id, "gate": "production",
                                                          "note": f"{fr.name} season {se.number} sent to production review"})
    except sv.ToolError as e:
        s.rollback()
        raise HTTPException(400, str(e))
    raise HTTPException(400, "Unhandled action")


class OverrideBody(BaseModel):
    status: Literal["GREEN", "YELLOW", "RED", "GREY"]
    reason: str
    evidence_url: Optional[str] = None


@app.post("/api/stories/{story_id}/copyright-override")
def copyright_override(story_id: int, body: OverrideBody, s: Session = Depends(get_db)):
    try:
        r = sv.override_copyright(s, story_id, body.status, body.reason, body.evidence_url)
    except sv.ToolError as e:
        raise HTTPException(400, str(e))
    s.commit()
    return r


class PubDateBody(BaseModel):
    year: int = Field(..., ge=-3000, le=2100)
    source_url: Optional[str] = None
    note: str = Field(..., min_length=5)


@app.post("/api/stories/{story_id}/publication-date")
def human_pub_date(story_id: int, body: PubDateBody, s: Session = Depends(get_db)):
    st = s.get(Story, story_id)
    if not st:
        raise HTTPException(404)
    sv._ev(s, st.id, kind="publication_date", claim=f"Human-verified first publication {body.year}: {body.note}", value=str(body.year),
           source_name="Human reviewer", source_url=body.source_url, confidence="high")
    s.add(Approval(target_type="story", target_id=st.id, gate="override", decision=f"pub_year:{body.year}", reason=body.note, decided_by="human"))
    s.commit()
    return tool_or_400(s, "research_copyright_status", {"story_id": st.id, "refresh_evidence": False})


@app.get("/api/stories/{story_id}/copyright-report.md", response_class=PlainTextResponse)
def report_md(story_id: int, s: Session = Depends(get_db)):
    try:
        md = sv.copyright_report_md(s, story_id)
    except sv.ToolError as e:
        raise HTTPException(404, str(e))
    st = s.get(Story, story_id)
    fn = re.sub(r"[^A-Za-z0-9]+", "_", st.title)[:60]
    return PlainTextResponse(md, headers={"Content-Disposition": f'attachment; filename="copyright_report_{fn}.md"'})


@app.get("/api/stories/{story_id}/copyright-report.html", response_class=HTMLResponse)
def report_html(story_id: int, s: Session = Depends(get_db)):
    try:
        md = sv.copyright_report_md(s, story_id)
    except sv.ToolError as e:
        raise HTTPException(404, str(e))
    return HTMLResponse(_md_to_html(md))


def _md_to_html(md: str) -> str:
    import html as h
    out, in_table = [], False
    for line in md.split("\n"):
        esc = h.escape(line)
        esc = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", esc)
        esc = re.sub(r"\[(.+?)\]\((https?://[^)]+)\)", r'<a href="\2">\1</a>', esc)
        if line.startswith("|"):
            cells = [c.strip() for c in esc.strip("|").split("|")]
            if set(line.replace("|", "").strip()) <= {"-"}:
                continue
            if not in_table:
                out.append("<table>")
                in_table = True
                out.append("<tr>" + "".join(f"<th>{c}</th>" for c in cells) + "</tr>")
            else:
                out.append("<tr>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>")
            continue
        if in_table:
            out.append("</table>")
            in_table = False
        if line.startswith("# "):
            out.append(f"<h1>{esc[2:]}</h1>")
        elif line.startswith("## "):
            out.append(f"<h2>{esc[3:]}</h2>")
        elif line.startswith("### "):
            out.append(f"<h3>{esc[4:]}</h3>")
        elif line.startswith("> "):
            out.append(f"<blockquote>{esc[5:]}</blockquote>")
        elif line.startswith("- "):
            out.append(f"<li>{esc[2:]}</li>")
        elif line.strip():
            out.append(f"<p>{esc}</p>")
    if in_table:
        out.append("</table>")
    css = ("body{font:14px/1.5 -apple-system,Segoe UI,sans-serif;max-width:960px;margin:32px auto;padding:0 16px;color:#111}"
           "table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}"
           "blockquote{background:#fff7e0;border-left:4px solid #e0a800;margin:0;padding:8px 12px}@media print{a{color:#000}}")
    return f"<!doctype html><html><head><meta charset='utf-8'><title>Copyright report</title><style>{css}</style></head><body>{''.join(out)}</body></html>"


# --------------------------------------------------------------------------------------- radar / scan

@app.get("/api/radar")
def radar(s: Session = Depends(get_db)):
    pts = []
    for st in s.scalars(select(Story)):
        pts.append({"id": st.id, "title": st.title, "score": st.overall_score, "status": st.copyright_status, "category": (st.categories or ["Other"])[0],
                    "categories": st.categories, "year": st.original_pub_year, "cost": st.est_production_cost, "audiences": st.audiences,
                    "discovered_at": st.discovered_at.isoformat(), "source": st.discovered_via, "is_demo": st.is_demo})
    return {"points": pts, "categories": gutenberg.CATEGORIES, "scanner": settings_store.get(s, "scanner")}


class ScanBody(BaseModel):
    categories: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)
    limit: Optional[int] = None
    min_pub_year: Optional[int] = None
    max_pub_year: Optional[int] = None


@app.post("/api/scan")
def scan_now(body: ScanBody = Body(default_factory=ScanBody), s: Session = Depends(get_db)):
    sc = settings_store.get(s, "scanner")
    params = ag.scan_params(sc, body.model_dump())
    if params.get("limit"):
        params["limit"] = min(params["limit"], sc["max_new_per_scan"])
    return enqueue_or_400(s, "scan", None, None, params, priority=1)


@app.post("/api/scan/{state}")
def scan_state(state: Literal["pause", "resume"], s: Session = Depends(get_db)):
    sc = settings_store.get(s, "scanner")
    sc["paused"] = state == "pause"
    settings_store.put(s, "scanner", sc)
    n = 0
    if state == "pause":
        for t in s.scalars(select(AgentTask).where(AgentTask.task_type == "scan", AgentTask.status == "queued")):
            t.status, t.error = "cancelled", "Scanning paused by user"
            n += 1
    emit(s, "scan.state", f"Scanner {'paused' if sc['paused'] else 'resumed'}", agent="A01")
    s.commit()
    return {"paused": sc["paused"], "cancelled_queued_scans": n}


# --------------------------------------------------------------------------------------- rankings / copyright / trends

@app.get("/api/rankings")
def rankings(s: Session = Depends(get_db), eligible_only: bool = True, category: Optional[str] = None, limit: int = 100):
    r = tool_or_400(s, "rank_franchise_opportunities", {"limit": limit, "eligible_only": eligible_only, "category": category}, caller="ui")
    ids = [x["story_id"] for x in r["ranking"]]
    scores = {sc.story_id: sc for sc in s.scalars(select(IPScore).where(IPScore.story_id.in_(ids)).order_by(IPScore.id))}
    for x in r["ranking"]:
        sc = scores.get(x["story_id"])
        x["dimensions"] = [{"key": d["key"], "label": d["label"], "points": d["points"], "weight": d["weight"], "basis": d["basis"]}
                           for d in (sc.dimensions if sc else [])]
    return r


@app.get("/api/copyright")
def copyright_overview(s: Session = Depends(get_db)):
    cutoff = cr.us_cutoff_year(date.today())
    queue = s.scalars(select(Story).where(Story.copyright_status.in_(("YELLOW", "GREY"))).order_by(Story.overall_score.desc().nulls_last())).all()
    red = s.scalars(select(Story).where(Story.copyright_status == "RED")).all()
    upcoming = s.scalars(select(Story).where(Story.original_pub_year.between(cutoff + 1, cutoff + 5)).order_by(Story.original_pub_year)).all()
    findings = s.scalars(select(CopyrightFinding).order_by(CopyrightFinding.id.desc()).limit(25)).all()
    overrides = s.scalars(select(Approval).where(Approval.gate == "override").order_by(Approval.id.desc()).limit(25)).all()
    return {
        "as_of": date.today().isoformat(), "us_cutoff_year": cutoff,
        "next_public_domain_day": f"{date.today().year + 1}-01-01", "entering_next": cutoff + 1,
        "counts": dict(s.execute(select(Story.copyright_status, func.count(Story.id)).group_by(Story.copyright_status)).all()),
        "review_queue": [sv.story_dict(s, x) for x in queue], "restricted": [sv.story_dict(s, x) for x in red],
        "upcoming": [sv.story_dict(s, x) for x in upcoming],
        "recent_findings": [{**_finding(f, brief=True), "story_id": f.story_id, "title": s.get(Story, f.story_id).title} for f in findings],
        "overrides": [{"story_id": a.target_id, "decision": a.decision, "reason": a.reason, "at": a.created_at.isoformat()} for a in overrides],
        "jurisdictions": {k: {"name": v["name"], "summary": v["summary"], "url": v["url"]} for k, v in cr.JURISDICTIONS.items()},
        "watchlist": [{"match": r["match"], "kind": r["kind"], "severity": r["severity"], "note": r["note"]} for r in cr.KNOWN_RISKS],
        "references": catalogs.REFERENCE_RESOURCES, "disclaimer": cr.DISCLAIMER,
    }


@app.get("/api/trends")
def trends(s: Session = Depends(get_db)):
    rows = []
    for st in s.scalars(select(Story)):
        m = {k: v for k, v in (st.metrics or {}).items() if not k.startswith("_")}
        if m:
            rows.append({"id": st.id, "title": st.title, "categories": st.categories, "status": st.copyright_status,
                         "downloads_30d": (m.get("gutenberg_downloads_30d") or {}).get("value"),
                         "want_to_read": (m.get("openlibrary_want_to_read") or {}).get("value"),
                         "editions": (m.get("openlibrary_editions") or {}).get("value"),
                         "youtube_top_views": (m.get("youtube_top_views") or {}).get("value"),
                         "ia_downloads": (m.get("ia_downloads_total") or {}).get("value"), "metrics": m, "saturation": st.saturation})
    rows.sort(key=lambda r: -(r["downloads_30d"] or 0))
    by_cat: dict[str, dict] = {}
    for r in rows:
        for c in r["categories"]:
            d = by_cat.setdefault(c, {"category": c, "titles": 0, "downloads_30d": 0})
            d["titles"] += 1
            d["downloads_30d"] += r["downloads_30d"] or 0
    return {"rows": rows, "by_category": sorted(by_cat.values(), key=lambda d: -d["downloads_30d"]),
            "sources": {"gutenberg": True, "openlibrary": True, "youtube": bool(YOUTUBE_API_KEY)},
            "note": "All figures are measured values from the named source with a retrieval date. Downloads and reading-log counts are "
                    "reader-interest proxies, not audience size. No figure on this page is estimated."}


# --------------------------------------------------------------------------------------- franchises / production

@app.get("/api/franchises")
def franchises(s: Session = Depends(get_db)):
    out = []
    for fr in s.scalars(select(Franchise).order_by(Franchise.id.desc())):
        st = s.get(Story, fr.story_id)
        eps = [e for se in fr.seasons for e in se.episodes]
        out.append({**_franchise_brief(fr), "story_id": st.id, "story_title": st.title, "target_audience": fr.target_audience,
                    "concept": fr.concept, "episodes_total": len(eps), "episodes_scripted": sum(1 for e in eps if e.script),
                    "visual_identity": (fr.bible or {}).get("visual_identity"), "merch": len(fr.merchandise or [])})
    return {"items": out}


@app.get("/api/franchises/{fid}")
def franchise_detail(fid: int, s: Session = Depends(get_db)):
    fr = s.get(Franchise, fid)
    if not fr:
        raise HTTPException(404)
    st = s.get(Story, fr.story_id)
    assets = s.scalars(select(ProductionAsset).where(ProductionAsset.franchise_id == fr.id).order_by(ProductionAsset.id)).all()
    return {"id": fr.id, "name": fr.name, "concept": fr.concept, "target_audience": fr.target_audience, "bible": fr.bible, "world": fr.world,
            "strategy": fr.strategy, "distribution": fr.distribution, "merchandise": fr.merchandise, "generated_by": fr.generated_by,
            "story": sv.story_dict(s, st),
            "characters": [{"id": c.id, "name": c.name, "role": c.role, "source_basis": c.source_basis, "original_elements": c.original_elements,
                            "design_brief": c.design_brief, "reference_prompt": c.reference_prompt, "consistency": c.consistency,
                            "approval_status": c.approval_status} for c in fr.characters],
            "seasons": [{"id": se.id, "number": se.number, "title": se.title, "synopsis": se.synopsis, "status": se.status, "aspect": se.aspect,
                         "episodes": [_ep(e, brief=True) for e in se.episodes]} for se in fr.seasons],
            "assets": [_asset(a) for a in assets],
            "projections": [{"id": p.id, "name": p.name, "results": p.results, "created_at": p.created_at.isoformat()}
                            for p in s.scalars(select(FinancialProjection).where(FinancialProjection.franchise_id == fr.id).order_by(FinancialProjection.id.desc()))]}


def _ep(e: Episode, brief: bool = False) -> dict:
    d = {"id": e.id, "number": e.number, "title": e.title, "logline": e.logline, "status": e.status, "duration_sec": e.duration_sec,
         "generated_by": e.generated_by, "has_script": bool(e.script), "platforms": list((e.prompts or {}).keys())}
    if not brief:
        d.update({"beats": e.beats, "script": e.script, "prompts": e.prompts, "thumbnail_prompt": e.thumbnail_prompt, "caption": e.caption})
    return d


def _asset(a: ProductionAsset) -> dict:
    return {"id": a.id, "kind": a.kind, "platform": a.platform, "prompt": a.prompt, "url": a.url, "status": a.status, "version": a.version,
            "notes": a.notes, "episode_id": a.episode_id, "character_id": a.character_id, "franchise_id": a.franchise_id,
            "created_at": a.created_at.isoformat()}


FR_ACTIONS = {"characters": "character_bible", "merchandise": "merchandise", "budget": "budget", "export": "export_package", "season": "season_outline"}


@app.post("/api/franchises/{fid}/actions/{action}")
def franchise_action(fid: int, action: str, body: ActionBody = Body(default_factory=ActionBody), s: Session = Depends(get_db)):
    fr = s.get(Franchise, fid)
    if not fr:
        raise HTTPException(404)
    if action == "export":   # synchronous so the UI gets the download link immediately
        return tool_or_400(s, "export_franchise_package", {"franchise_id": fid})
    if action not in FR_ACTIONS:
        raise HTTPException(400, f"Unknown action. Valid: {list(FR_ACTIONS)}")
    try:
        sv.require_production_clearance(s, s.get(Story, fr.story_id))
    except sv.ToolError as e:
        raise HTTPException(400, str(e))
    params = {"episodes": body.episodes} if action == "season" and body.episodes else None
    return enqueue_or_400(s, FR_ACTIONS[action], "franchise", fid, params, 2)


@app.get("/api/episodes/{eid}")
def episode_detail(eid: int, s: Session = Depends(get_db)):
    e = s.get(Episode, eid)
    if not e:
        raise HTTPException(404)
    se = s.get(Season, e.season_id)
    assets = s.scalars(select(ProductionAsset).where(ProductionAsset.episode_id == e.id).order_by(ProductionAsset.id)).all()
    return {**_ep(e), "season": {"id": se.id, "number": se.number, "title": se.title, "franchise_id": se.franchise_id},
            "assets": [_asset(a) for a in assets]}


class EpisodeAction(BaseModel):
    platform: Optional[Literal["generic", "openart", "higgsfield"]] = None
    status: Optional[str] = None
    reason: Optional[str] = None


@app.post("/api/episodes/{eid}/actions/{action}")
def episode_action(eid: int, action: Literal["script", "prompts", "status"], body: EpisodeAction = Body(default_factory=EpisodeAction),
                   s: Session = Depends(get_db)):
    if action == "script":
        return enqueue_or_400(s, "episode_script", "episode", eid, None, 1)
    if action == "prompts":
        return enqueue_or_400(s, "animation_prompts", "episode", eid, {"platform": body.platform or "generic"}, 1)
    return tool_or_400(s, "update_production_status", {"target_type": "episode", "target_id": eid, "status": body.status, "reason": body.reason,
                                                        "actor": "human"})


class ReviewBody(BaseModel):
    decision: Literal["approved", "rejected", "revise", "pending_review"]
    reason: Optional[str] = None
    url: Optional[str] = None


@app.post("/api/assets/{aid}/review")
def review_asset(aid: int, body: ReviewBody, s: Session = Depends(get_db)):
    return tool_or_400(s, "update_production_status", {"target_type": "asset", "target_id": aid, "status": body.decision, "reason": body.reason,
                                                        "url": body.url, "actor": "human"})


@app.post("/api/assets/{aid}/regenerate")
def regenerate_asset(aid: int, s: Session = Depends(get_db)):
    a = s.get(ProductionAsset, aid)
    if not a:
        raise HTTPException(404)
    if a.episode_id:
        return enqueue_or_400(s, "animation_prompts", "episode", a.episode_id, {"platform": a.platform}, 1)
    if a.character_id:
        return enqueue_or_400(s, "character_bible", "franchise", a.franchise_id, None, 1)
    raise HTTPException(400, "Nothing to regenerate")


@app.post("/api/seasons/{sid}/production-approval")
def approve_season(sid: int, body: ActionBody = Body(default_factory=ActionBody), s: Session = Depends(get_db)):
    return tool_or_400(s, "update_production_status", {"target_type": "season", "target_id": sid, "status": "production_approved",
                                                        "reason": body.reason, "actor": "human"})


@app.get("/api/production")
def production(s: Session = Depends(get_db)):
    eps = s.scalars(select(Episode).order_by(Episode.id)).all()
    seasons = {se.id: se for se in s.scalars(select(Season))}
    frs = {fr.id: fr for fr in s.scalars(select(Franchise))}
    lanes: dict[str, list] = {k: [] for k in sv.EPISODE_STATUSES}
    for e in eps:
        se = seasons[e.season_id]
        lanes.setdefault(e.status, []).append({**_ep(e, brief=True), "franchise": frs[se.franchise_id].name, "franchise_id": se.franchise_id,
                                               "season": se.number, "season_id": se.id})
    review = s.scalars(select(ProductionAsset).where(ProductionAsset.status.in_(("pending_review", "revise"))).order_by(ProductionAsset.id)).all()
    pend = s.scalars(select(Approval).where(Approval.decision == "submitted").order_by(Approval.id)).all()
    return {"lanes": lanes, "review_queue": [{**_asset(a), "franchise": frs[a.franchise_id].name} for a in review],
            "pending_approvals": [_approval(s, a) for a in pend],
            "integrations": {"generic": "Copy-ready prompts", "openart": "Prompt export only (no verified public API)",
                             "higgsfield": "Prompt export; optional manual run through the Higgsfield MCP server in Claude Code"}}


def _approval(s: Session, a: Approval) -> dict:
    label = None
    if a.target_type == "story":
        st = s.get(Story, a.target_id)
        label = st.title if st else None
    elif a.target_type == "season":
        se = s.get(Season, a.target_id)
        label = se.title if se else None
    return {"id": a.id, "target_type": a.target_type, "target_id": a.target_id, "gate": a.gate, "decision": a.decision, "reason": a.reason,
            "by": a.decided_by, "at": a.created_at.isoformat(), "label": label}


@app.get("/api/approvals")
def approvals(s: Session = Depends(get_db), pending: bool = True):
    q = select(Approval).order_by(Approval.id.desc()).limit(200)
    if pending:
        q = select(Approval).where(Approval.decision == "submitted").order_by(Approval.id)
    return {"items": [_approval(s, a) for a in s.scalars(q)]}


# --------------------------------------------------------------------------------------- finance

@app.post("/api/finance")
def finance_model(overrides: dict[str, float] = Body(default_factory=dict), s: Session = Depends(get_db)):
    unknown = set(overrides) - set(finance.DEFAULT_ASSUMPTIONS)
    if unknown:
        raise HTTPException(400, f"Unknown assumptions {sorted(unknown)}")
    res = finance.model({**settings_store.get(s, "financial_assumptions"), **overrides})
    res["llm_spend_this_month"] = round(sv.llm_spend_this_month(s), 4)
    res["projections"] = [{"id": p.id, "name": p.name, "results": p.results, "created_at": p.created_at.isoformat()}
                          for p in s.scalars(select(FinancialProjection).order_by(FinancialProjection.id.desc()).limit(20))]
    return res


@app.post("/api/finance/save")
def finance_save(body: dict = Body(...), s: Session = Depends(get_db)):
    name = body.get("name") or f"Scenario {datetime.now():%Y-%m-%d %H:%M}"
    a = {**settings_store.get(s, "financial_assumptions"), **(body.get("overrides") or {})}
    res = finance.model(a)
    p = FinancialProjection(name=name, assumptions=a, results={"scenarios": res["scenarios"], "break_even": res["break_even"]})
    s.add(p)
    s.commit()
    return {"id": p.id, "name": name}


# --------------------------------------------------------------------------------------- agents / tasks / activity

@app.get("/api/agents")
def agents(s: Session = Depends(get_db)):
    return {"agents": ag.agent_stats(s), "worker": {"embedded": EMBEDDED_WORKER, "heartbeat": ag.WORKER.heartbeat},
            "llm": {"configured": llm.available(), "enabled": settings_store.get(s, "llm")["enabled"], "model": ANTHROPIC_MODEL,
                    "spend_this_month": round(sv.llm_spend_this_month(s), 4), "budget": settings_store.get(s, "llm")["monthly_budget_usd"]}}


@app.get("/api/agents/{code}/tasks")
def agent_tasks(code: str, s: Session = Depends(get_db), limit: int = 50):
    return {"items": [ag.task_dict(t) for t in s.scalars(select(AgentTask).where(AgentTask.agent_code == code).order_by(AgentTask.id.desc()).limit(limit))]}


@app.post("/api/agents/{code}/{state}")
def agent_state(code: str, state: Literal["pause", "resume"], s: Session = Depends(get_db)):
    if code not in {a["code"] for a in ag.AGENTS}:
        raise HTTPException(404)
    cfg = settings_store.get(s, "agents")
    paused = set(cfg["paused"])
    paused.add(code) if state == "pause" else paused.discard(code)
    cfg["paused"] = sorted(paused)
    settings_store.put(s, "agents", cfg)
    emit(s, "agent.state", f"{code} {state}d by user", agent=code)
    s.commit()
    return {"paused": cfg["paused"]}


@app.get("/api/tasks")
def tasks(s: Session = Depends(get_db), status: Optional[str] = None, limit: int = 100):
    q = select(AgentTask).order_by(AgentTask.id.desc()).limit(limit)
    if status:
        q = select(AgentTask).where(AgentTask.status.in_(status.split(","))).order_by(AgentTask.id.desc()).limit(limit)
    return {"items": [ag.task_dict(t) for t in s.scalars(q)]}


@app.post("/api/tasks/{tid}/{op}")
def task_op(tid: int, op: Literal["cancel", "retry"], s: Session = Depends(get_db)):
    t = s.get(AgentTask, tid)
    if not t:
        raise HTTPException(404)
    if op == "cancel":
        if t.status not in ("queued", "blocked"):
            raise HTTPException(400, f"Cannot cancel a {t.status} task")
        t.status, t.error = "cancelled", "Cancelled by user"
    else:
        if t.status not in ("failed", "blocked", "cancelled"):
            raise HTTPException(400, f"Cannot retry a {t.status} task")
        t.status, t.error, t.attempts = "queued", None, 0
    emit(s, "task." + op, f"Task #{t.id} {op} by user", agent=t.agent_code, task_id=t.id)
    s.commit()
    return ag.task_dict(t)


@app.get("/api/activity")
def activity(s: Session = Depends(get_db), after_id: int = 0, limit: int = 100, agent: Optional[str] = None):
    q = select(ActivityLog).where(ActivityLog.id > after_id)
    if agent:
        q = q.where(ActivityLog.agent_code == agent)
    rows = s.scalars(q.order_by(ActivityLog.id.desc()).limit(limit)).all()
    return {"items": [_act(a) for a in rows]}


@app.get("/api/events")
async def events(request: Request, after_id: Optional[int] = None):
    """Server-sent events: one `message` per activity-log row, polled from the DB (works with a separate worker process)."""
    async def gen():
        last = after_id
        if last is None:
            with SessionLocal() as s:
                last = s.scalar(select(func.max(ActivityLog.id))) or 0
        yield f"event: hello\ndata: {json.dumps({'last_id': last})}\n\n"
        idle = 0
        while not await request.is_disconnected():
            with SessionLocal() as s:
                rows = s.scalars(select(ActivityLog).where(ActivityLog.id > last).order_by(ActivityLog.id).limit(100)).all()
                payload = [_act(r) for r in rows]
            for p in payload:
                last = p["id"]
                yield f"id: {p['id']}\ndata: {json.dumps(p)}\n\n"
            idle = 0 if payload else idle + 1
            if idle >= 15:
                idle = 0
                yield ": keep-alive\n\n"
            await asyncio.sleep(1.0)
    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# --------------------------------------------------------------------------------------- settings / collections / tools

@app.get("/api/settings")
def get_settings(s: Session = Depends(get_db)):
    return {"settings": settings_store.all_settings(s), "categories": gutenberg.CATEGORIES, "jurisdictions": list(cr.JURISDICTIONS),
            "weight_labels": scoring.LABELS}


@app.put("/api/settings/{key}")
def put_setting(key: str, value: Any = Body(...), s: Session = Depends(get_db)):
    if key not in settings_store.DEFAULTS:
        raise HTTPException(404, "Unknown setting")
    if key == "scoring_weights":
        if set(value) != set(scoring.DEFAULT_WEIGHTS):
            raise HTTPException(400, f"Weights must have exactly these keys: {list(scoring.DEFAULT_WEIGHTS)}")
        if any(float(v) < 0 for v in value.values()):
            raise HTTPException(400, "Weights cannot be negative")
        if round(sum(float(v) for v in value.values()), 6) != 100:
            raise HTTPException(400, f"Weights must total 100 (got {sum(float(v) for v in value.values())})")
    if key == "financial_assumptions":
        unknown = set(value) - set(finance.DEFAULT_ASSUMPTIONS)
        if unknown:
            raise HTTPException(400, f"Unknown assumptions {sorted(unknown)}")
    if key == "llm" and value.get("enabled") and not llm.available():
        raise HTTPException(400, "Set ANTHROPIC_API_KEY in backend/.env (or run `ant auth login`) before enabling the LLM.")
    base = settings_store.get(s, key)
    merged = {**base, **value} if isinstance(base, dict) else value
    res = settings_store.put(s, key, merged)
    emit(s, "settings.updated", f"Settings updated: {key}")
    if key == "scoring_weights":
        for st in s.scalars(select(Story).where(Story.overall_score.is_not(None))):
            ag.enqueue(s, "score", "story", st.id, requested_by="settings", priority=7, force=True)
    s.commit()
    return res


@app.get("/api/collections")
def collections(s: Session = Depends(get_db)):
    return {"items": [{"id": c.id, "name": c.name, "story_ids": c.story_ids, "count": len(c.story_ids)} for c in s.scalars(select(Collection).order_by(Collection.name))]}


@app.post("/api/collections")
def create_collection(body: dict = Body(...), s: Session = Depends(get_db)):
    name = (body.get("name") or "").strip()
    if not name:
        raise HTTPException(400, "Name required")
    if s.scalars(select(Collection).where(Collection.name == name)).first():
        raise HTTPException(400, "A collection with that name exists")
    c = Collection(name=name, story_ids=[int(i) for i in body.get("story_ids", [])])
    s.add(c)
    s.commit()
    return {"id": c.id, "name": c.name}


@app.post("/api/collections/{cid}/{op}")
def collection_op(cid: int, op: Literal["add", "remove", "delete"], body: dict = Body(default_factory=dict), s: Session = Depends(get_db)):
    c = s.get(Collection, cid)
    if not c:
        raise HTTPException(404)
    if op == "delete":
        s.delete(c)
        s.commit()
        return {"deleted": cid}
    ids = set(c.story_ids)
    for i in body.get("story_ids", []):
        ids.add(int(i)) if op == "add" else ids.discard(int(i))
    c.story_ids = sorted(ids)
    s.commit()
    return {"id": c.id, "story_ids": c.story_ids}


@app.get("/api/tools")
def list_tools():
    return {"tools": [{"name": n, "description": t["description"], "mutates": t["mutates"], "input_schema": t["input"].model_json_schema()}
                      for n, t in sv.TOOLS.items()]}


@app.post("/api/tools/{name}")
def run_tool(name: str, args: dict = Body(default_factory=dict), s: Session = Depends(get_db)):
    out = sv.call_tool(s, name, args, caller="api")
    s.commit()
    return out


@app.get("/api/tool-logs")
def tool_logs(s: Session = Depends(get_db), limit: int = 100):
    return {"items": [{"id": l.id, "ts": l.ts.isoformat(), "tool": l.tool, "caller": l.caller, "ok": l.ok, "error": l.error,
                       "duration_ms": l.duration_ms, "tokens_in": l.tokens_in, "tokens_out": l.tokens_out, "cost_usd": l.cost_usd,
                       "input": l.input, "summary": l.output_summary}
                      for l in s.scalars(select(ToolCallLog).order_by(ToolCallLog.id.desc()).limit(limit))]}


@app.get("/api/integrations")
def integrations(s: Session = Depends(get_db)):
    return {"items": [
        {"name": "Project Gutenberg catalog feed", "kind": "discovery", "status": "active", "auth": "none", "url": gutenberg.CATALOG_URL},
        {"name": "Project Gutenberg book RDF", "kind": "enrichment / rights", "status": "active", "auth": "none", "url": "https://www.gutenberg.org/cache/epub/"},
        {"name": "Gutendex", "kind": "enrichment fallback", "status": "active (fallback; often slow)", "auth": "none", "url": "https://gutendex.com"},
        {"name": "Internet Archive Advanced Search", "kind": "discovery", "status": "active", "auth": "none", "url": "https://archive.org/advancedsearch.php"},
        {"name": "Open Library Search", "kind": "publication evidence / demand", "status": "active", "auth": "none", "url": "https://openlibrary.org/dev/docs/api/search"},
        {"name": "HathiTrust Bibliographic API", "kind": "rights evidence", "status": "active", "auth": "none", "url": "https://catalog.hathitrust.org/api/volumes/brief/oclc/"},
        {"name": "Library of Congress JSON API", "kind": "publication evidence", "status": "best effort (rate-limited, sometimes unavailable)", "auth": "none", "url": "https://www.loc.gov/apis/"},
        {"name": "Wikisource (MediaWiki API)", "kind": "source text lookup", "status": "best effort (requires polite User-Agent; set IPR_CONTACT)", "auth": "none", "url": "https://en.wikisource.org/w/api.php"},
        {"name": "Google Books API", "kind": "publication evidence", "status": "configured" if GOOGLE_BOOKS_API_KEY else "unauthenticated (low quota)", "auth": "GOOGLE_BOOKS_API_KEY (optional)", "url": "https://developers.google.com/books"},
        {"name": "Standard Ebooks", "kind": "source text", "status": "link only — OPDS feeds require Patrons Circle access (HTTP 401)", "auth": "patron", "url": "https://standardebooks.org"},
        {"name": "Duke CSPD / Cornell / US Copyright Office", "kind": "legal references", "status": "reference links (no APIs)", "auth": "none", "url": "https://www.copyright.gov/circs/circ15a.pdf"},
        {"name": "YouTube Data API v3", "kind": "trend data", "status": "configured" if YOUTUBE_API_KEY else "not configured", "auth": "YOUTUBE_API_KEY", "url": "https://developers.google.com/youtube/v3"},
        {"name": "Anthropic Claude", "kind": "creative generation", "status": ("configured" if llm.available() else "not configured") + (", enabled" if settings_store.get(s, "llm")["enabled"] else ", disabled in Settings"), "auth": "ANTHROPIC_API_KEY", "url": "https://platform.claude.com"},
        {"name": "OpenArt", "kind": "animation", "status": "prompt export only — no public video API verified", "auth": "n/a", "url": "https://openart.ai"},
        {"name": "Higgsfield", "kind": "animation", "status": "prompt export; Higgsfield MCP can be used manually from Claude Code with explicit approval", "auth": "Higgsfield account", "url": "https://higgsfield.ai"},
        {"name": "USPTO trademark search", "kind": "trademark", "status": "manual search links (no API call)", "auth": "n/a", "url": "https://tmsearch.uspto.gov"},
    ]}


@app.get("/api/exports/{name}")
def download_export(name: str):
    if not re.fullmatch(r"franchise_\d+_\d+\.zip", name):
        raise HTTPException(404)
    path = sv.EXPORTS_DIR / name
    if not path.exists():
        raise HTTPException(404)
    return FileResponse(path, media_type="application/zip", filename=name)
