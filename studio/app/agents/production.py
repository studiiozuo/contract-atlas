"""Agents 08–12 and 14: Onboarding, Scriptwriter, Storyboard Director, Character & Brand
Designer, Animation Production, Quality Assurance. Post-production lives in postprod.py.

Hard gates (enforced here, not just in the UI):
  * no project work before verified payment (projects only exist after process_woo_order);
  * no script before onboarding is submitted with asset permissions confirmed;
  * no rendering before the storyboard is approved by the founder (and by the client when the
    package includes a custom storyboard) and the production budget is approved;
  * no render job beyond the project budget without a budget_overrun approval.
"""
from __future__ import annotations

import re
import tempfile
from pathlib import Path

from pydantic import BaseModel, Field

from ..catalog import package
from ..config import get_settings
from ..core import (BudgetExceeded, agent_run, audit, check_project_budget, is_approved, on_approve,
                    project_spend, record_ledger, request_approval)
from ..db import get_store, now_iso
from ..integrations import claude
from ..integrations.production_services import RatesMissing, estimate_scene_cost, rates
from .. import storage
from . import postprod
from .registry import PRODUCTION_STAGES

P = "studio_projects"
WORDS_PER_SECOND = 2.5  # ~150 wpm, a comfortable commercial VO pace


class GateError(RuntimeError):
    pass


def set_stage(project_id: str, stage: str, actor: str, note: str = "") -> dict:
    if stage not in PRODUCTION_STAGES:
        raise ValueError(stage)
    store = get_store()
    proj = store.get(P, project_id)
    hist = list(proj.get("stage_history", [])) + [{"stage": stage, "at": now_iso(), "by": actor, "note": note}]
    proj = store.update(P, project_id, {"stage": stage, "stage_history": hist})
    audit(actor, "project.stage", P, project_id, {"stage": stage, "note": note})
    return proj


def _doc(project_id: str, kind: str) -> dict | None:
    rows = get_store().list("studio_documents", {"project_id": project_id, "kind": kind})
    return rows[0] if rows else None  # newest first


def _save_doc(project_id: str, kind: str, content: dict, source: str) -> dict:
    prev = _doc(project_id, kind)
    return get_store().insert("studio_documents", {
        "project_id": project_id, "kind": kind, "content": content, "source": source,
        "version": (prev["version"] + 1) if prev else 1, "status": "draft"})


# ─── Agent 08 — Customer Onboarding ────────────────────────────────────────
ONBOARDING_FIELDS = ["marketing_objective", "target_customer", "animation_style", "voiceover_preferences",
                     "call_to_action", "brand_notes", "key_messages", "website"]


class CreativeBrief(BaseModel):
    summary: str
    objective: str
    audience: str
    key_messages: list[str]
    tone_and_style: str
    voiceover: str
    call_to_action: str
    mandatory_elements: list[str]
    avoid: list[str]
    open_questions: list[str] = Field(description="Anything missing or ambiguous the founder must confirm")


def submit_onboarding(project_id: str, answers: dict, *, permissions_confirmed: bool, formats: list[str]) -> dict:
    store = get_store()
    proj = store.get(P, project_id)
    if proj["stage"] not in ("onboarding", "payment_verified"):
        raise GateError("Onboarding has already been submitted.")
    if not permissions_confirmed:
        raise GateError("Please confirm you own or are authorised to use every asset you upload.")
    pkg = package(proj["package_id"])
    included = list(pkg.get("formats", ["16:9"]))
    chosen = [f for f in dict.fromkeys(formats) if f in postprod.FORMATS]
    extras = [f for f in chosen if f not in included][: int(proj.get("extra_formats", 0))]  # paid add-on formats only
    formats = [f for f in chosen if f in included] + extras or included
    clean = {k: str(answers.get(k, "")).strip()[:3000] for k in ONBOARDING_FIELDS}
    store.update(P, project_id, {"onboarding": clean, "formats": formats, "asset_permission_confirmed": True,
                                 "onboarding_submitted_at": now_iso()})
    audit("customer", "onboarding.submitted", P, project_id)
    build_brief(project_id)
    return set_stage(project_id, "script", "onboarding")


def build_brief(project_id: str) -> dict:
    store = get_store()
    proj = store.get(P, project_id)
    ob = proj.get("onboarding", {})
    assets = store.list("studio_assets", {"project_id": project_id})
    with agent_run("onboarding", f"Creative brief: {proj['title']}", P, project_id) as run:
        if claude.available():
            b = claude.structured(
                CreativeBrief,
                system="You turn customer onboarding answers into a crisp creative brief for an animated commercial. "
                       "Use only what the customer wrote. List gaps as open questions rather than filling them in.",
                prompt=f"Package: {proj['package_id']}, {proj['duration_seconds']} seconds, formats {proj['formats']}.\n"
                       f"Answers: {ob}\nUploaded assets: {[a['kind'] + ': ' + a['filename'] for a in assets]}",
                what="creative brief", run=run, project_id=project_id, max_tokens=3000)
            brief, source = b.model_dump(), "claude"
        else:
            brief = {"summary": f"{proj['duration_seconds']}-second animated commercial.",
                     "objective": ob.get("marketing_objective"), "audience": ob.get("target_customer"),
                     "key_messages": [m.strip() for m in (ob.get("key_messages") or "").split("\n") if m.strip()],
                     "tone_and_style": ob.get("animation_style"), "voiceover": ob.get("voiceover_preferences"),
                     "call_to_action": ob.get("call_to_action"), "mandatory_elements": ["Logo"] if any(a["kind"] == "logo" for a in assets) else [],
                     "avoid": [], "open_questions": [f"Missing: {k}" for k, v in ob.items() if not v]}
            source = "structured"
        doc = _save_doc(project_id, "brief", brief, source)
        run.output = {"doc_id": doc["id"]}
    return doc


# ─── Agent 09 — Scriptwriter ───────────────────────────────────────────────
class ScriptLine(BaseModel):
    start: float
    end: float
    voiceover: str = Field(description="Spoken words in this beat; empty if none")
    on_screen_text: str
    visual: str


class Script(BaseModel):
    title: str
    hook: str
    lines: list[ScriptLine]
    call_to_action: str


def validate_script(script: dict, duration: float, has_vo: bool) -> list[str]:
    problems = []
    lines = script.get("lines", [])
    if not lines:
        return ["Script has no lines."]
    if abs(lines[0]["start"]) > 0.01:
        problems.append("First beat must start at 0s.")
    for a, b in zip(lines, lines[1:]):
        if abs(a["end"] - b["start"]) > 0.05:
            problems.append(f"Gap/overlap between {a['end']}s and {b['start']}s.")
    if abs(lines[-1]["end"] - duration) > 0.5:
        problems.append(f"Script runs {lines[-1]['end']}s; it must run {duration}s.")
    words = sum(len(l["voiceover"].split()) for l in lines)
    max_words = int(duration * WORDS_PER_SECOND)
    if has_vo and words > max_words:
        problems.append(f"Voiceover has {words} words; {duration:.0f}s allows about {max_words}.")
    for l in lines:
        if l["voiceover"] and len(l["voiceover"].split()) > (l["end"] - l["start"]) * WORDS_PER_SECOND + 2:
            problems.append(f"Beat {l['start']}–{l['end']}s has too many words for its length.")
    return problems


def write_script(project_id: str, actor: str, feedback: str = "") -> dict:
    store = get_store()
    proj = store.get(P, project_id)
    if not proj.get("asset_permission_confirmed"):
        raise GateError("Onboarding must be completed (with asset permissions) before scripting.")
    brief = _doc(project_id, "brief")
    dur = float(proj["duration_seconds"])
    has_vo = bool(proj.get("includes_voiceover"))
    with agent_run("script", f"Script: {proj['title']}", P, project_id) as run:
        if not claude.available():
            raise claude.ClaudeUnavailable("Configure ANTHROPIC_API_KEY, or write the script in the dashboard editor.")
        prompt = (f"Brief: {brief['content'] if brief else proj.get('onboarding')}\n\nWrite a {dur:.0f}-second "
                  f"commercial. Beats must be contiguous from 0 to exactly {dur:.0f} seconds. "
                  f"{'Voiceover at most ' + str(int(dur * WORDS_PER_SECOND)) + ' words total.' if has_vo else 'No voiceover: on-screen text and music only; leave voiceover empty.'} "
                  f"Open with a hook in the first 3 seconds, show benefits, end with the call to action. "
                  f"Make no claims the brief doesn't support (no prices, awards, guarantees or statistics unless given)."
                  + (f"\nRevision feedback: {feedback}" if feedback else ""))
        script, problems = None, []
        for _ in range(2):  # one corrective retry
            s = claude.structured(Script, system="You are a commercial scriptwriter for short animated ads.",
                                  prompt=prompt + (f"\nFix these problems: {problems}" if problems else ""),
                                  what="script", run=run, project_id=project_id, max_tokens=4000)
            script = s.model_dump()
            problems = validate_script(script, dur, has_vo)
            if not problems:
                break
        doc = _save_doc(project_id, "script", {**script, "validation": problems}, "claude")
        run.output = {"doc_id": doc["id"], "problems": problems}
    return doc


def save_script_manual(project_id: str, script: dict, actor: str) -> dict:
    proj = get_store().get(P, project_id)
    problems = validate_script(script, float(proj["duration_seconds"]), bool(proj.get("includes_voiceover")))
    return _save_doc(project_id, "script", {**script, "validation": problems}, f"manual:{actor}")


def approve_document(doc_id: str, actor: str) -> dict:
    store = get_store()
    doc = store.get("studio_documents", doc_id)
    if doc["content"].get("validation"):
        raise GateError("Fix validation problems before approving: " + "; ".join(doc["content"]["validation"]))
    doc = store.update("studio_documents", doc_id, {"status": "approved", "approved_by": actor, "approved_at": now_iso()})
    audit(actor, f"{doc['kind']}.approved", "studio_documents", doc_id)
    if doc["kind"] == "script":
        set_stage(doc["project_id"], "storyboard_approval", actor)
    return doc


# ─── Agent 10 — Storyboard Director ────────────────────────────────────────
class Scene(BaseModel):
    number: int
    duration: float
    character_actions: str
    environment: str
    camera_angle: str
    camera_movement: str
    lighting: str
    dialogue: str
    sound_effects: str
    transition: str
    generation_prompt: str = Field(description="Self-contained prompt for the image/video model, including the "
                                               "character reference names and style")
    render_kind: str = Field(description="'video' for motion scenes, 'image' for stills animated in post")


class Storyboard(BaseModel):
    style_guide: str
    scenes: list[Scene]


def validate_storyboard(sb: dict, duration: float) -> list[str]:
    total = sum(float(s["duration"]) for s in sb.get("scenes", []))
    problems = []
    if not sb.get("scenes"):
        problems.append("No scenes.")
    if abs(total - duration) > 0.5:
        problems.append(f"Scenes total {total:.1f}s; the video is {duration:.0f}s.")
    for s in sb.get("scenes", []):
        if float(s["duration"]) > 10:
            problems.append(f"Scene {s['number']} is {s['duration']}s; keep generated scenes to 10s or less.")
        if s.get("render_kind") not in ("video", "image"):
            problems.append(f"Scene {s['number']} has an invalid render kind.")
    return problems


def write_storyboard(project_id: str, actor: str) -> dict:
    store = get_store()
    proj = store.get(P, project_id)
    script = _doc(project_id, "script")
    if not script or script["status"] != "approved":
        raise GateError("Approve the script before storyboarding.")
    refs = store.list("studio_assets", {"project_id": project_id, "kind": "character_ref"})
    dur = float(proj["duration_seconds"])
    with agent_run("storyboard", f"Storyboard: {proj['title']}", P, project_id) as run:
        if not claude.available():
            raise claude.ClaudeUnavailable("Configure ANTHROPIC_API_KEY, or enter the storyboard manually.")
        sb, problems = None, []
        for _ in range(2):
            out = claude.structured(
                Storyboard, system="You are a storyboard director for short animated commercials. Keep characters "
                                   "visually consistent by naming the same reference in every prompt.",
                prompt=f"Approved script: {script['content']}\nCharacter references: "
                       f"{[r.get('name') + ': ' + r.get('description', '') for r in refs]}\n"
                       f"Brief: {(_doc(project_id, 'brief') or {}).get('content')}\n"
                       f"Break it into numbered scenes whose durations sum to exactly {dur:.0f}s (each ≤10s). Prefer "
                       f"'image' scenes where motion isn't essential — they cost far less."
                       + (f"\nFix: {problems}" if problems else ""),
                what="storyboard", run=run, project_id=project_id, max_tokens=8000)
            sb = out.model_dump()
            problems = validate_storyboard(sb, dur)
            if not problems:
                break
        doc = _save_doc(project_id, "storyboard", {**sb, "validation": problems}, "claude")
        if not problems:
            _request_storyboard_signoff(proj, doc)
        run.output = {"doc_id": doc["id"], "problems": problems}
    return doc


def _request_storyboard_signoff(proj: dict, doc: dict) -> None:
    try:
        est = estimate_render_cost(doc["content"])
    except RatesMissing:
        est = None
    request_approval("storyboard", f"Storyboard v{doc['version']} for {proj['title']}", entity="studio_documents",
                     entity_id=doc["id"], requested_by="storyboard", amount_usd=est or 0,
                     payload={"project_id": proj["id"], "estimated_render_usd": est,
                              "budget_usd": proj.get("production_budget_usd")})


@on_approve("storyboard")
def _storyboard_approved(approval: dict, actor: str) -> dict:
    store = get_store()
    doc = store.update("studio_documents", approval["entity_id"],
                       {"status": "approved", "approved_by": actor, "approved_at": now_iso()})
    proj = store.get(P, doc["project_id"])
    if proj.get("includes_storyboard") and not doc.get("client_approved"):
        return {"waiting_for": "client"}
    set_stage(proj["id"], "asset_creation", actor)
    return {"stage": "asset_creation"}


def client_approve_storyboard(project_id: str, approve: bool, notes: str) -> dict:
    store = get_store()
    doc = _doc(project_id, "storyboard")
    if not doc:
        raise GateError("No storyboard yet.")
    doc = store.update("studio_documents", doc["id"], {"client_approved": approve, "client_notes": notes,
                                                        "client_decided_at": now_iso()})
    audit("customer", "storyboard.client_decision", "studio_documents", doc["id"], {"approved": approve})
    if approve and doc["status"] == "approved":
        set_stage(project_id, "asset_creation", "customer")
    return doc


def storyboard_ready(project_id: str) -> dict:
    proj = get_store().get(P, project_id)
    doc = _doc(project_id, "storyboard")
    if not doc or doc["status"] != "approved":
        raise GateError("The storyboard must be approved by the founder before any rendering.")
    if proj.get("includes_storyboard") and not doc.get("client_approved"):
        raise GateError("This package includes a custom storyboard — the client must approve it first.")
    if not proj.get("budget_approved"):
        raise GateError("Approve the project's production budget first.")
    return doc


# ─── Agent 11 — Character & Brand Designer ─────────────────────────────────
def add_character_ref(project_id: str, name: str, description: str, prompt: str, image_key: str | None,
                      actor: str) -> dict:
    row = get_store().insert("studio_assets", {
        "project_id": project_id, "kind": "character_ref", "name": name, "description": description,
        "prompt": prompt, "key": image_key, "filename": f"{name}.png" if image_key else "",
        "license": "studio-generated", "permission": "owned"})
    audit(actor, "character_ref.added", "studio_assets", row["id"], {"name": name})
    return row


# ─── Agent 12 — Animation Production ───────────────────────────────────────
def estimate_render_cost(storyboard: dict) -> float:
    allowance = float(rates()["render_attempt_allowance"])
    total = 0.0
    for s in storyboard["scenes"]:
        total += estimate_scene_cost("higgsfield", float(s["duration"]), s.get("render_kind", "video"))
    return round(total * allowance, 2)


def create_render_jobs(project_id: str, actor: str) -> dict:
    """Prepare one render job per storyboard scene and request paid-generation approval for
    the batch, after checking the estimate fits the approved project budget."""
    store = get_store()
    proj = store.get(P, project_id)
    doc = storyboard_ready(project_id)
    with agent_run("animation", f"Plan renders: {proj['title']}", P, project_id) as run:
        jobs, batch_est = [], 0.0
        for s in doc["content"]["scenes"]:
            est = estimate_scene_cost("higgsfield", float(s["duration"]), s["render_kind"])
            batch_est += est
            jobs.append(store.insert("studio_renders", {
                "purpose": "production", "project_id": project_id, "storyboard_id": doc["id"],
                "scene_no": s["number"], "seconds": s["duration"], "kind": s["render_kind"],
                "provider": "higgsfield", "prompt": s["generation_prompt"], "estimated_usd": est,
                "status": "awaiting_approval", "attempt": 1}))
        check_project_budget(proj, batch_est, "Scene renders")  # raises BudgetExceeded
        appr = request_approval("paid_generation", f"Render {len(jobs)} scenes for {proj['title']}",
                                entity=P, entity_id=project_id, requested_by="animation", amount_usd=batch_est,
                                payload={"render_ids": [j["id"] for j in jobs],
                                         "budget_usd": proj["production_budget_usd"],
                                         "spent_usd": project_spend(project_id)})
        run.output = {"jobs": len(jobs), "estimate_usd": round(batch_est, 2), "approval_id": appr["id"]}
    return run.output


@on_approve("paid_generation")
def _generation_approved(approval: dict, actor: str) -> dict:
    store = get_store()
    ids = approval["payload"].get("render_ids", [])
    for rid in ids:
        r = store.get("studio_renders", rid)
        if r and r["status"] == "awaiting_approval":
            store.update("studio_renders", rid, {"status": "approved", "approval_id": approval["id"]})
    if approval["entity"] == P:
        proj = store.get(P, approval["entity_id"])
        if proj["stage"] == "asset_creation":
            set_stage(proj["id"], "animation", actor)
    return {"approved_jobs": len(ids)}


def register_render_result(render_id: str, *, succeeded: bool, actual_usd: float, result_key: str | None,
                           result_url: str | None, notes: str, actor: str) -> dict:
    """Record the outcome of a render run in Higgsfield/OpenArt. Cost is always recorded,
    including failed attempts."""
    store = get_store()
    r = store.get("studio_renders", render_id)
    if r["status"] not in ("approved", "running"):
        raise GateError("Only approved render jobs can receive results.")
    if actual_usd:
        record_ledger("cost_generation", actual_usd, description=f"{r['provider']} render scene {r['scene_no']} "
                      f"attempt {r['attempt']}", project_id=r.get("project_id"), source=r["provider"],
                      external_ref=f"render:{render_id}")
    patch = {"status": "succeeded" if succeeded else "failed", "actual_usd": actual_usd, "notes": notes,
             "result_key": result_key, "result_url": result_url, "completed_at": now_iso(), "registered_by": actor}
    if succeeded and r.get("watermark") and (result_key or result_url):
        patch.update(_watermark(r, result_key or result_url))
    r = store.update("studio_renders", render_id, patch)
    audit(actor, "render.result", "studio_renders", render_id, {"succeeded": succeeded, "usd": actual_usd})
    return r


def _watermark(render: dict, src: str) -> dict:
    tmp = Path(tempfile.mkdtemp(prefix="wm-"))
    local = storage.fetch_to(src, tmp / "src.png")
    out = postprod.watermark_image(local, tmp / "preview.png", f"PREVIEW · {get_settings().studio_name}")
    saved = storage.put_file(f"previews/{render.get('concept_id', 'misc')}", str(out))
    return {"watermarked_key": saved["key"], "watermarked_url": storage.signed_url(saved["key"], 30 * 24 * 3600)}


def retry_render(render_id: str, actor: str) -> dict:
    store = get_store()
    r = store.get("studio_renders", render_id)
    if r["status"] != "failed":
        raise GateError("Only failed renders can be retried.")
    proj = store.get(P, r["project_id"])
    check_project_budget(proj, float(r["estimated_usd"]), f"Retry of scene {r['scene_no']}")
    new = store.insert("studio_renders", {**{k: r[k] for k in ("purpose", "project_id", "storyboard_id", "scene_no",
                                                                 "seconds", "kind", "provider", "prompt", "estimated_usd")},
                                          "attempt": r["attempt"] + 1, "status": "awaiting_approval",
                                          "retry_of": render_id})
    request_approval("paid_generation", f"Retry scene {r['scene_no']} (attempt {new['attempt']}) for {proj['title']}",
                     entity="studio_renders", entity_id=new["id"], requested_by="animation",
                     amount_usd=new["estimated_usd"], payload={"render_ids": [new["id"]]})
    return new


def request_budget_overrun(project_id: str, new_budget: float, reason: str, actor: str) -> dict:
    proj = get_store().get(P, project_id)
    return request_approval("budget_overrun", f"Raise budget for {proj['title']} to ${new_budget:.2f}",
                            entity=P, entity_id=project_id, requested_by=actor,
                            amount_usd=new_budget - float(proj["production_budget_usd"]),
                            payload={"new_budget_usd": new_budget, "reason": reason})


# ─── Agent 13 hook — assemble the edit from approved renders ───────────────
def assemble_project(project_id: str, actor: str, cta: str | None = None) -> dict:
    store = get_store()
    proj = store.get(P, project_id)
    doc = storyboard_ready(project_id)
    scenes = sorted(doc["content"]["scenes"], key=lambda s: s["number"])
    renders = [r for r in store.list("studio_renders", {"project_id": project_id, "status": "succeeded"})]
    best = {}
    for r in sorted(renders, key=lambda r: r["attempt"]):
        best[r["scene_no"]] = r
    missing = [s["number"] for s in scenes if s["number"] not in best]
    if missing:
        raise GateError(f"Scenes without an approved render: {missing}")
    assets = store.list("studio_assets", {"project_id": project_id})

    def asset(kind):
        a = [x for x in assets if x["kind"] == kind and x.get("permission") in ("owned", "licensed", "customer_authorized")]
        return a[0] if a else None

    music, vo, logo = asset("music"), asset("voiceover"), asset("logo")
    if proj.get("includes_voiceover") and not vo:
        raise GateError("This package includes voiceover — add the licensed voiceover track first.")
    if music is None:
        raise GateError("Add a licensed music track (with its licence recorded) before assembly.")
    with agent_run("post", f"Assemble {proj['title']}", P, project_id) as run:
        tmp = Path(tempfile.mkdtemp(prefix="proj-"))
        scene_inputs = []
        for s in scenes:
            r = best[s["number"]]
            ext = ".png" if r["kind"] == "image" else ".mp4"
            scene_inputs.append({"path": storage.fetch_to(r.get("result_key") or r["result_url"], tmp / f"s{s['number']}{ext}"),
                                 "seconds": float(s["duration"])})
        fetch = lambda a, name: storage.fetch_to(a["key"], tmp / (name + Path(a["filename"]).suffix)) if a else None
        script = _doc(project_id, "script")
        cues = None
        if proj.get("includes_subtitles") and script:
            cues = [{"start": l["start"], "end": l["end"], "text": l["voiceover"] or l["on_screen_text"]}
                    for l in script["content"]["lines"]]
        result = postprod.assemble(scene_inputs, tmp / "out", formats=proj.get("formats", ["16:9"]), cues=cues,
                                   voiceover=fetch(vo, "vo"), music=fetch(music, "music"), logo=fetch(logo, "logo"),
                                   cta=cta or (script["content"].get("call_to_action") if script else None))
        deliverables = {}
        for fmt, path in result["outputs"].items():
            saved = storage.put_file(f"projects/{project_id}/deliverables", path)
            deliverables[fmt] = saved["key"]
        srt_key = storage.put_file(f"projects/{project_id}/deliverables", result["subtitles"])["key"] if result["subtitles"] else None
        cut = store.insert("studio_documents", {"project_id": project_id, "kind": "cut", "status": "draft",
                                                "version": len(store.list("studio_documents", {"project_id": project_id, "kind": "cut"})) + 1,
                                                "content": {"deliverables": deliverables, "subtitles": srt_key,
                                                            "duration": result["duration"],
                                                            "local": result["outputs"]}, "source": "ffmpeg"})
        set_stage(project_id, "quality_control", "post")
        run.output = {"cut_id": cut["id"]}
    return cut


# ─── Agent 14 — Quality Assurance ──────────────────────────────────────────
MANUAL_CHECKS = ["character_consistency", "no_visual_artifacts", "brand_accuracy", "audio_sync"]


def qa_check(project_id: str, manual: dict[str, bool], actor: str) -> dict:
    store = get_store()
    proj = store.get(P, project_id)
    cuts = store.list("studio_documents", {"project_id": project_id, "kind": "cut"})
    if not cuts:
        raise GateError("No assembled cut to check.")
    cut = cuts[0]
    checks = []
    with agent_run("qa", f"QA {proj['title']}", P, project_id) as run:
        tmp = Path(tempfile.mkdtemp(prefix="qa-"))
        for fmt, key in cut["content"]["deliverables"].items():
            path = storage.fetch_to(key, tmp / f"{fmt.replace(':', 'x')}.mp4")
            info = postprod.probe(path)
            w, h = postprod.FORMATS[fmt]
            checks.append({"check": f"{fmt} duration", "pass": abs(info["duration"] - proj["duration_seconds"]) <= 0.5,
                           "detail": f"{info['duration']:.2f}s vs {proj['duration_seconds']}s"})
            checks.append({"check": f"{fmt} resolution", "pass": (info["width"], info["height"]) == (w, h),
                           "detail": f"{info['width']}x{info['height']}"})
            lufs = postprod.measure_lufs(path)
            checks.append({"check": f"{fmt} loudness", "pass": lufs is not None and abs(lufs - postprod.TARGET_LUFS) <= 1.5,
                           "detail": f"{lufs} LUFS"})
            checks.append({"check": f"{fmt} has audio", "pass": info["has_audio"], "detail": ""})
        required = set(proj.get("formats", []))
        checks.append({"check": "all formats delivered", "pass": required <= set(cut["content"]["deliverables"]),
                       "detail": ", ".join(sorted(required))})
        if proj.get("includes_subtitles"):
            script = _doc(project_id, "script")
            srt = storage.fetch_to(cut["content"]["subtitles"], tmp / "s.srt").read_text() if cut["content"].get("subtitles") else ""
            want = re.sub(r"\W+", " ", " ".join(l["voiceover"] or l["on_screen_text"] for l in script["content"]["lines"])).lower().split()
            have = set(re.sub(r"\W+", " ", srt).lower().split())
            coverage = sum(1 for w in want if w in have) / max(1, len(want))
            checks.append({"check": "subtitles match script", "pass": coverage >= 0.98, "detail": f"{coverage:.0%} of words"})
        assets = store.list("studio_assets", {"project_id": project_id})
        unlicensed = [a["filename"] for a in assets if a["kind"] in ("music", "voiceover", "logo", "image")
                      and a.get("permission") not in ("owned", "licensed", "customer_authorized")]
        checks.append({"check": "asset permissions recorded", "pass": not unlicensed, "detail": ", ".join(unlicensed)})
        for m in MANUAL_CHECKS:
            checks.append({"check": m.replace("_", " "), "pass": bool(manual.get(m)), "detail": "founder review"})
        passed = all(c["pass"] for c in checks)
        store.update("studio_documents", cut["id"], {"qa": checks, "qa_passed": passed, "qa_at": now_iso()})
        if passed:
            set_stage(project_id, "client_review", "qa")
        else:
            failed = [c["check"] for c in checks if not c["pass"]]
            back = "animation" if any(c in failed for c in ("character consistency", "no visual artifacts")) else "editing"
            set_stage(project_id, back, "qa", note="QA failed: " + ", ".join(failed))
        run.output = {"passed": passed}
    return {"passed": passed, "checks": checks}


def deliver(project_id: str, actor: str) -> dict:
    store = get_store()
    proj = store.get(P, project_id)
    if proj["stage"] != "client_review":
        raise GateError("Deliver after the client has reviewed the QA-passed cut.")
    cut = store.list("studio_documents", {"project_id": project_id, "kind": "cut"})[0]
    if not cut.get("qa_passed"):
        raise GateError("The latest cut has not passed QA.")
    store.update(P, project_id, {"delivered_at": now_iso()})
    return set_stage(project_id, "delivery", actor)
