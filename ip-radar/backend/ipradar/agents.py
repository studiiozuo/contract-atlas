"""Agent workforce + orchestrator.

* 12 agents, each a set of task types mapped onto the shared tools in `services`.
* Tasks live in `agent_tasks` (persistent queue). Duplicate tasks are refused by dedupe key.
* The Executive Supervisor (A12) chains pipeline steps, retries failures once, enforces throughput /
  budget limits and routes items into human approval. It never approves anything itself.
* The worker runs in a background thread (embedded in the API process by default) or standalone:
  `python -m ipradar.agents`.
"""
from __future__ import annotations

import logging
import threading
import time
import traceback
from datetime import datetime, timedelta, timezone
from typing import Callable, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import services as sv
from . import settings_store
from .db import init_db, session_scope
from .events import emit
from .models import AgentTask, Episode, Franchise, IPScore, Season, Story, utcnow

log = logging.getLogger("ipradar.agents")

AGENTS = [
    {"code": "A01", "name": "IP Scout", "role": "Continuously discovers new public-domain stories and adds them to the research database.",
     "tasks": ["scan"]},
    {"code": "A02", "name": "Copyright Investigator", "role": "Researches publication dates, renewals, translations, trademarks; writes evidence reports.",
     "tasks": ["research_copyright", "fetch_source"]},
    {"code": "A03", "name": "Trend Analyst", "role": "Collects measured demand signals (catalog downloads, reading logs, YouTube when configured).",
     "tasks": ["analyze_demand"]},
    {"code": "A04", "name": "Franchise Strategist", "role": "Scores and ranks multi-season and spin-off potential.",
     "tasks": ["score"]},
    {"code": "A05", "name": "Creative Director", "role": "Develops adaptation concepts, world-building and visual identity (franchise bible).",
     "tasks": ["franchise_bible"]},
    {"code": "A06", "name": "Screenwriter", "role": "Converts approved source material into serialized seasons and 90-second scripts.",
     "tasks": ["season_outline", "episode_script"]},
    {"code": "A07", "name": "Character Designer", "role": "Original character design briefs, reference prompts and consistency documents.",
     "tasks": ["character_bible"]},
    {"code": "A08", "name": "Production Engineer", "role": "Structured animation prompts for available production platforms; storyboard queue.",
     "tasks": ["animation_prompts"]},
    {"code": "A09", "name": "Commercial Analyst", "role": "Production expenses, break-even and monetization scenarios.",
     "tasks": ["budget"]},
    {"code": "A10", "name": "Merchandise Director", "role": "Merchandise concepts around original franchise assets.",
     "tasks": ["merchandise"]},
    {"code": "A11", "name": "Distribution Strategist", "role": "Platform-specific publishing strategy and production packages. Never publishes.",
     "tasks": ["export_package"]},
    {"code": "A12", "name": "Executive Supervisor", "role": "Coordinates agents, validates results, handles errors, maintains approval gates.",
     "tasks": ["executive_review"]},
]
AGENT_BY_TASK = {t: a["code"] for a in AGENTS for t in a["tasks"]}

# task_type -> (tool name, function(task) -> args)
HANDLERS: dict[str, tuple[str, Callable[[AgentTask], dict]]] = {
    "scan": ("discover_public_domain_stories", lambda t: t.params),
    "research_copyright": ("research_copyright_status", lambda t: {"story_id": t.target_id, **t.params}),
    "fetch_source": ("fetch_original_source", lambda t: {"story_id": t.target_id}),
    "analyze_demand": ("analyze_audience_demand", lambda t: {"story_id": t.target_id}),
    "score": ("calculate_ip_score", lambda t: {"story_id": t.target_id}),
    "franchise_bible": ("generate_franchise_bible", lambda t: {"story_id": t.target_id}),
    "character_bible": ("generate_character_bible", lambda t: {"franchise_id": t.target_id}),
    "season_outline": ("generate_season_outline", lambda t: {"franchise_id": t.target_id, **t.params}),
    "episode_script": ("generate_episode_script", lambda t: {"episode_id": t.target_id}),
    "animation_prompts": ("generate_animation_prompt", lambda t: {"episode_id": t.target_id, **t.params}),
    "budget": ("calculate_production_budget", lambda t: {"franchise_id": t.target_id}),
    "merchandise": ("generate_merchandise_concepts", lambda t: {"franchise_id": t.target_id}),
    "export_package": ("export_franchise_package", lambda t: {"franchise_id": t.target_id}),
}
# Research results are reused for this long before the same task may run again.
FRESHNESS = {"research_copyright": timedelta(days=7), "analyze_demand": timedelta(days=3), "score": timedelta(hours=1)}
PRODUCTION_TASKS = {"episode_script", "animation_prompts"}


class TaskRejected(Exception):
    pass


def enqueue(s: Session, task_type: str, target_type: Optional[str] = None, target_id: Optional[int] = None,
            params: Optional[dict] = None, priority: int = 5, requested_by: str = "human", force: bool = False) -> AgentTask:
    """Queue a task unless an identical one is queued/running (or fresh). Returns the existing or new task."""
    if task_type not in AGENT_BY_TASK:
        raise TaskRejected(f"Unknown task type {task_type}")
    params = params or {}
    key = f"{task_type}:{target_type}:{target_id}:{sorted(params.items()) if task_type != 'scan' else ''}"
    live = s.scalars(select(AgentTask).where(AgentTask.dedupe_key == key, AgentTask.status.in_(("queued", "running")))).first()
    if live:
        return live
    if not force and task_type in FRESHNESS:
        recent = s.scalars(select(AgentTask).where(AgentTask.dedupe_key == key, AgentTask.status == "done",
                                                   AgentTask.finished_at >= utcnow() - FRESHNESS[task_type])).first()
        if recent:
            return recent
    t = AgentTask(agent_code=AGENT_BY_TASK[task_type], task_type=task_type, target_type=target_type, target_id=target_id,
                  dedupe_key=key, params=params, priority=priority, requested_by=requested_by)
    s.add(t)
    s.flush()
    emit(s, "task.queued", f"{AGENT_BY_TASK[task_type]} queued {task_type}" + (f" for {target_type} #{target_id}" if target_id else ""),
         agent=t.agent_code, task_id=t.id)
    return t


def _throughput_ok(s: Session) -> bool:
    cap = settings_store.get(s, "financial_assumptions")["max_episodes_per_month"]
    start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    n = s.scalar(select(func.count(AgentTask.id)).where(AgentTask.task_type == "episode_script", AgentTask.status == "done",
                                                         AgentTask.finished_at >= start)) or 0
    return n < cap


def run_task(s: Session, t: AgentTask) -> None:
    t.status, t.started_at, t.attempts = "running", utcnow(), t.attempts + 1
    emit(s, "task.started", f"{t.agent_code} started {t.task_type}" + (f" #{t.target_id}" if t.target_id else ""), agent=t.agent_code, task_id=t.id)
    s.commit()
    if t.task_type in PRODUCTION_TASKS and not _throughput_ok(s):
        t.status, t.error, t.finished_at = "blocked", "Monthly production throughput limit reached (Settings → Finance)", utcnow()
        emit(s, "task.blocked", f"{t.agent_code} blocked: throughput limit", agent=t.agent_code, level="warn", task_id=t.id)
        return
    if t.task_type == "executive_review":
        res = executive_review(s, t.target_id)
        t.status, t.result, t.finished_at = "done", res, utcnow()
        emit(s, "task.done", f"A12 reviewed story #{t.target_id}: {res['verdict']}", agent="A12", task_id=t.id)
        return
    tool, argf = HANDLERS[t.task_type]
    out = sv.call_tool(s, tool, argf(t), caller=t.agent_code)
    u = out.get("usage") or {}
    t.tokens_in += u.get("tokens_in", 0)
    t.tokens_out += u.get("tokens_out", 0)
    t.cost_usd = round(t.cost_usd + u.get("cost_usd", 0.0), 4)
    if out["ok"]:
        t.status, t.result, t.error, t.finished_at = "done", _compact(out["result"]), None, utcnow()
        emit(s, "task.done", f"{t.agent_code} finished {t.task_type}" + (f" #{t.target_id}" if t.target_id else ""), agent=t.agent_code, task_id=t.id)
        supervise(s, t, out["result"])
    else:
        err = out["error"]
        gate = err.startswith("Blocked")
        if not gate and t.attempts < 2:
            t.status, t.error = "queued", f"Attempt {t.attempts} failed: {err} — retrying"
            emit(s, "task.retry", f"A12 retrying {t.task_type}: {err}", agent="A12", level="warn", task_id=t.id)
        else:
            t.status, t.error, t.finished_at = "blocked" if gate else "failed", err, utcnow()
            emit(s, "task.failed", f"{t.agent_code} {t.task_type} {'blocked' if gate else 'failed'}: {err}", agent=t.agent_code, level="error", task_id=t.id)


def _compact(r: dict) -> dict:
    """Keep task results small: drop large nested payloads (they live in their own tables)."""
    return {k: v for k, v in r.items() if k not in ("bible", "characters", "prompts", "checks", "dimensions", "concepts", "scenarios")}


def supervise(s: Session, t: AgentTask, result: dict) -> None:
    """A12: chain the pipeline DISCOVER → … → EXECUTIVE REVIEW and franchise development steps."""
    research = settings_store.get(s, "research")
    if t.task_type == "scan" and research["auto_research_new"]:
        for sid in result.get("new_story_ids", []):
            enqueue(s, "research_copyright", "story", sid, requested_by="A12", priority=4)
    elif t.task_type == "research_copyright":
        enqueue(s, "analyze_demand", "story", t.target_id, requested_by="A12", priority=5)
    elif t.task_type == "analyze_demand":
        enqueue(s, "score", "story", t.target_id, requested_by="A12", priority=5, force=True)
    elif t.task_type == "score":
        enqueue(s, "executive_review", "story", t.target_id, requested_by="A12", priority=6)
    elif t.task_type == "franchise_bible":
        fid = result["franchise_id"]
        enqueue(s, "character_bible", "franchise", fid, requested_by="A12", priority=3)
        enqueue(s, "budget", "franchise", fid, requested_by="A12", priority=6)
        enqueue(s, "merchandise", "franchise", fid, requested_by="A12", priority=7)
    elif t.task_type == "season_outline":
        se = s.get(Season, result["season_id"])
        for ep in se.episodes:
            enqueue(s, "episode_script", "episode", ep.id, requested_by="A12", priority=4)
    elif t.task_type == "episode_script":
        plat = settings_store.get(s, "production")["default_platform"]
        enqueue(s, "animation_prompts", "episode", t.target_id, {"platform": plat}, requested_by="A12", priority=5)
    elif t.task_type == "budget":
        from .models import FinancialProjection
        fr = s.get(Franchise, t.target_id)
        s.add(FinancialProjection(franchise_id=fr.id, name=f"{fr.name} — season budget", assumptions=result.get("assumptions", {}),
                                  results={"franchise": result.get("franchise"), "break_even": result.get("break_even")}))


def executive_review(s: Session, story_id: int) -> dict:
    """Validate the research trail and route GREEN stories to the human approval queue."""
    st = s.get(Story, story_id)
    issues = []
    f = sv.latest_finding(s, story_id)
    sc = sv.latest_score(s, story_id)
    if not f:
        issues.append("No copyright finding on record")
    if st.copyright_status == "GREEN" and f and f.confidence == "low":
        issues.append("GREEN with low confidence")
    if not sc:
        issues.append("No score on record")
    if sc and sc.eligible and st.copyright_status != "GREEN":
        issues.append("Score marked eligible while copyright is not GREEN (corrected)")
        sc.eligible = False
    sv._advance(st, "EXECUTIVE_REVIEW")
    if st.copyright_status == "GREEN" and not issues and st.approval_state == "pending":
        sv.submit_for_approval(s, sv.SubmitIn(target_type="story", target_id=st.id, gate="ip",
                                              note=f"Score {st.overall_score}{' (provisional)' if st.score_provisional else ''}; copyright GREEN ({f.confidence})"))
        verdict = "submitted for human IP approval"
    elif st.copyright_status in ("YELLOW", "GREY"):
        verdict = "held: copyright research unresolved"
    elif st.copyright_status == "RED":
        verdict = "excluded: protected/restricted"
    else:
        verdict = "held: " + "; ".join(issues) if issues else "no action"
    return {"story_id": story_id, "verdict": verdict, "issues": issues}


def agent_stats(s: Session) -> list[dict]:
    paused = set(settings_store.get(s, "agents")["paused"])
    out = []
    for a in AGENTS:
        q = select(AgentTask).where(AgentTask.agent_code == a["code"])
        running = s.scalars(q.where(AgentTask.status == "running")).first()
        queued = s.scalar(select(func.count(AgentTask.id)).where(AgentTask.agent_code == a["code"], AgentTask.status == "queued")) or 0
        done = s.scalar(select(func.count(AgentTask.id)).where(AgentTask.agent_code == a["code"], AgentTask.status == "done")) or 0
        failed = s.scalar(select(func.count(AgentTask.id)).where(AgentTask.agent_code == a["code"], AgentTask.status.in_(("failed", "blocked")))) or 0
        tok = s.execute(select(func.coalesce(func.sum(AgentTask.tokens_in), 0), func.coalesce(func.sum(AgentTask.tokens_out), 0),
                               func.coalesce(func.sum(AgentTask.cost_usd), 0.0)).where(AgentTask.agent_code == a["code"])).one()
        last = s.scalars(q.order_by(AgentTask.id.desc()).limit(1)).first()
        status = "paused" if a["code"] in paused else "working" if running else "queued" if queued else \
            "error" if last and last.status == "failed" else "idle"
        out.append({**a, "status": status, "current": _task_dict(running) if running else None, "queued": queued, "completed": done,
                    "failures": failed, "tokens_in": tok[0], "tokens_out": tok[1], "cost_usd": round(float(tok[2]), 4),
                    "last": _task_dict(last) if last else None})
    return out


def _task_dict(t: AgentTask) -> dict:
    return {"id": t.id, "agent": t.agent_code, "type": t.task_type, "target_type": t.target_type, "target_id": t.target_id,
            "status": t.status, "error": t.error, "attempts": t.attempts, "tokens_in": t.tokens_in, "tokens_out": t.tokens_out,
            "cost_usd": t.cost_usd, "requested_by": t.requested_by, "result": t.result,
            "created_at": t.created_at.isoformat() if t.created_at else None,
            "started_at": t.started_at.isoformat() if t.started_at else None,
            "finished_at": t.finished_at.isoformat() if t.finished_at else None}


task_dict = _task_dict


# ------------------------------------------------------------------------------------- worker


class Worker:
    def __init__(self, poll: float = 1.0):
        self.poll = poll
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self.heartbeat: Optional[str] = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._thread = threading.Thread(target=self._loop, name="ipradar-worker", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        with session_scope() as s:   # recover tasks orphaned by a crash/restart
            for t in s.scalars(select(AgentTask).where(AgentTask.status == "running")):
                t.status, t.error = "queued", "Requeued after worker restart"
        while not self._stop.is_set():
            try:
                self.tick()
            except Exception:  # never let the loop die
                log.error("worker tick failed:\n%s", traceback.format_exc())
                time.sleep(3)
            self._stop.wait(self.poll)

    def tick(self) -> bool:
        self.heartbeat = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with session_scope() as s:
            self._schedule(s)
            paused = settings_store.get(s, "agents")["paused"]
            t = s.scalars(select(AgentTask).where(AgentTask.status == "queued", AgentTask.agent_code.not_in(paused or ["-"]))
                          .order_by(AgentTask.priority, AgentTask.id).limit(1)).first()
            if not t:
                return False
            try:
                run_task(s, t)
            except Exception as e:
                s.rollback()
                t = s.get(AgentTask, t.id)
                t.status, t.error, t.finished_at = "failed", f"Unhandled error: {e}", utcnow()
                emit(s, "task.failed", f"{t.agent_code} crashed on {t.task_type}: {e}", agent=t.agent_code, level="error", task_id=t.id)
            return True

    def _schedule(self, s: Session) -> None:
        sc = settings_store.get(s, "scanner")
        if not sc["enabled"] or sc["paused"]:
            return
        last = datetime.fromisoformat(sc["last_scan_at"]) if sc.get("last_scan_at") else None
        if last is None or datetime.now(timezone.utc) - last >= timedelta(hours=sc["interval_hours"]):
            if not s.scalars(select(AgentTask).where(AgentTask.task_type == "scan", AgentTask.status.in_(("queued", "running")))).first():
                enqueue(s, "scan", params=scan_params(sc), requested_by="scheduler", priority=8)
                sc["last_scan_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")   # avoid re-queue while it runs
                settings_store.put(s, "scanner", sc)


def scan_params(sc: dict, overrides: Optional[dict] = None) -> dict:
    p = {"categories": sc.get("categories") or [], "sources": sc.get("sources") or ["gutenberg"], "limit": sc["max_new_per_scan"],
         "language": sc.get("language", "en")}
    if sc.get("min_pub_year"):
        p["min_pub_year"] = sc["min_pub_year"]
    if sc.get("max_pub_year"):
        p["max_pub_year"] = sc["max_pub_year"]
    p.update({k: v for k, v in (overrides or {}).items() if v not in (None, [], "")})
    return p


WORKER = Worker()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    init_db()
    print("IP Radar worker running. Ctrl+C to stop.")
    WORKER.start()
    try:
        while True:
            time.sleep(5)
    except KeyboardInterrupt:
        WORKER.stop()
