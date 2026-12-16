"""FastAPI backend for the PixelSpun Music Video Command Center.

/api/*     — Bearer PIXELSPUN_API_TOKEN (held server-side by the WordPress plugin only)
/media/*   — HMAC-signed, expiring URLs (browser <video>/<img>)
/events    — Server-Sent Events, HMAC-signed URL
/oauth/*   — OAuth callbacks (state is HMAC-signed)
"""
from __future__ import annotations

import asyncio
import os
import json
import shutil
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Body, Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse

from . import album as album_mod
from . import config, db, pipeline, security
from .agents import distribution, importer, presets
from .agents.analysis import load as load_analysis
from .providers import registry
from .publishers import youtube

WORKER: pipeline.Worker | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global WORKER
    config.ensure_dirs()
    db.migrate()
    if os.environ.get("PIXELSPUN_EMBEDDED_WORKER", "1") == "1":
        WORKER = pipeline.Worker()
        WORKER.start()
    yield
    if WORKER:
        WORKER.shutdown()


app = FastAPI(title="PixelSpun Music Video Command Center", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["GET"], allow_headers=["*"])


def auth(request: Request) -> None:
    if not security.check_api_token(request.headers.get("authorization")):
        raise HTTPException(401, "Invalid or missing API token")


def _url(rel: str | None) -> str | None:
    return security.media_url(rel) if rel else None


async def _save_upload(f: UploadFile) -> Path:
    tmp = config.DATA_DIR / "uploads" / f"{uuid.uuid4().hex}{Path(f.filename or '').suffix.lower()}"
    with open(tmp, "wb") as out:
        shutil.copyfileobj(f.file, out)
    return tmp


# ------------------------------------------------------------------ meta
@app.get("/health")
def health() -> dict:
    return {"ok": True, "worker_threads": WORKER.n if WORKER else 0}


@app.get("/api/meta", dependencies=[Depends(auth)])
def meta() -> dict:
    return {"presets": {k: v["label"] for k, v in presets.PRESETS.items()}, "stages": pipeline.STAGES,
            "agents": [{"key": k, "label": lbl} for k, lbl in pipeline.AGENTS],
            "platforms": {k: v["label"] for k, v in distribution.PLATFORMS.items()},
            "emergency_stop": db.get_setting("emergency_stop", False), "require_approval": db.get_setting("require_approval", True),
            "total_spent_usd": db.q1("SELECT COALESCE(SUM(cost_usd),0) s FROM generation_jobs")["s"]}


# ------------------------------------------------------------------ studio
@app.post("/api/songs", dependencies=[Depends(auth)])
async def upload_song(file: UploadFile | None = File(None), suno_url: str = Form(""), title: str = Form(""), artist: str = Form(""),
                      lyrics: str = Form(""), aesthetic: str = Form("anime_premium"), brief: str = Form(""),
                      aspect: str = Form("16:9"), resolution: str = Form("1080p"), lip_sync: bool = Form(False),
                      captions: bool = Form(True), max_spend: float = Form(0.0), commercial_use: str = Form("unknown"),
                      generate: bool = Form(True), project_id: int | None = Form(None),
                      character_ref: UploadFile | None = File(None), character_ref_authorized: bool = Form(False)) -> dict:
    kw = dict(title=title or None, artist=artist or None, lyrics=lyrics or None, commercial_use=commercial_use)
    try:
        if file is not None and file.filename:
            res = importer.import_file(await _save_upload(file), file.filename, **kw)
        elif suno_url:
            res = await asyncio.to_thread(importer.import_url, suno_url, **kw)
        else:
            raise HTTPException(400, "Upload an audio file or provide a Suno URL")
    except importer.ImportErrorUser as e:
        raise HTTPException(400, str(e)) from e
    song = res["song"]
    if res["duplicate"]:
        existing = db.q1("SELECT id FROM video_projects WHERE song_id=? ORDER BY id DESC LIMIT 1", (song["id"],))
        if existing and not project_id:
            return {"duplicate": True, "song_id": song["id"], "project_id": existing["id"], "message": "This exact audio was already imported"}
    if lyrics and res["duplicate"]:
        db.ex("UPDATE songs SET lyrics_manual=? WHERE id=?", (lyrics, song["id"]))
    if project_id:  # attach audio to a draft project (e.g. the REG A test project)
        db.ex("UPDATE video_projects SET song_id=?, status='idle', status_message='Audio attached' WHERE id=?", (song["id"], project_id))
        pid = project_id
        pipeline.set_agent(pid, "suno_import", "completed", f"Imported {song['title']} ({song['duration']:.1f}s)")
    else:
        pid = pipeline.create_project(song["id"], aesthetic=aesthetic, brief=brief, aspect=aspect, resolution=resolution,
                                      lip_sync=lip_sync, captions=captions, max_spend=max_spend)
    if character_ref is not None and character_ref.filename:
        if not character_ref_authorized:
            raise HTTPException(400, "Confirm you are authorized to use this person's likeness")
        dst = config.DATA_DIR / "assets" / f"p{pid}" / f"user_ref{Path(character_ref.filename).suffix.lower()}"
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(await _save_upload(character_ref)), dst)
        db.ex("UPDATE characters SET user_reference_path=?, photo_authorized=1 WHERE artist_id=? AND id=(SELECT MIN(id) FROM characters WHERE artist_id=?)",
              (str(dst.relative_to(config.DATA_DIR)), song["artist_id"], song["artist_id"]))
        db.ex("INSERT INTO visual_assets(project_id,kind,path,provider,native_ai) VALUES(?,?,?,?,0)",
              (pid, "user_reference", str(dst.relative_to(config.DATA_DIR)), "user_upload"))
    if generate:
        pipeline.start(pid)
    return {"song_id": song["id"], "project_id": pid, "duplicate": res["duplicate"]}


@app.post("/api/projects/draft", dependencies=[Depends(auth)])
def draft_project(body: dict = Body(...)) -> dict:
    pid = db.ex("""INSERT INTO video_projects(title,aesthetic,creative_brief,aspect,resolution,status,status_message)
                   VALUES(?,?,?,?,?, 'awaiting_audio', 'Waiting for your uploaded song')""",
                (body["title"], body.get("aesthetic", "anime_premium"), body.get("brief", ""), body.get("aspect", "16:9"),
                 body.get("resolution", "1080p")))
    for key, _ in pipeline.AGENTS:
        pipeline.set_agent(pid, key, "idle")
    pipeline.set_agent(pid, "suno_import", "requires_approval", "Upload the finished song to begin")
    return {"project_id": pid}


@app.post("/api/albums", dependencies=[Depends(auth)])
async def upload_album(request: Request) -> dict:
    form = await request.form()
    # accept "files", "files[]" and "files[N]" (PHP cURL cannot repeat a field name)
    files = [v for k, v in form.multi_items() if k == "files" or k.startswith("files[") if hasattr(v, "filename")]
    artist, album_title = form.get("artist") or "Unknown Artist", form.get("album_title") or "Untitled Album"
    aesthetic, brief = form.get("aesthetic") or "anime_premium", form.get("brief") or ""
    resolution, commercial_use = form.get("resolution") or "1080p", form.get("commercial_use") or "unknown"
    generate = str(form.get("generate", "true")).lower() in ("1", "true", "yes", "on")
    if not 1 <= len(files) <= 30:
        raise HTTPException(400, "Album mode accepts up to 30 songs")
    artist_id = importer.get_or_create_artist(artist)
    aid = album_mod.create_album(artist_id, album_title, aesthetic, brief)
    created = []
    for n, f in enumerate(files, 1):
        try:
            res = importer.import_file(await _save_upload(f), f.filename, artist=artist, album_id=aid, track_no=n, commercial_use=commercial_use)
        except importer.ImportErrorUser as e:
            created.append({"file": f.filename, "error": str(e)})
            continue
        s = res["song"]
        pid = pipeline.create_project(s["id"], aesthetic=aesthetic, brief=brief, resolution=resolution, album_id=aid)
        if generate:
            pipeline.start(pid)
        created.append({"file": f.filename, "song_id": s["id"], "project_id": pid, "duplicate": res["duplicate"]})
    return {"album_id": aid, "tracks": created}


@app.get("/api/albums/{album_id}", dependencies=[Depends(auth)])
def get_album(album_id: int) -> dict:
    a = album_mod.album_status(album_id)
    ident = json.loads(a["identity_json"])
    a["trailer_url"] = _url(ident.get("trailer"))
    return a


# ------------------------------------------------------------------ production
def _project_card(p: dict) -> dict:
    song = db.q1("SELECT s.title, s.cover_path, s.duration, a.name artist FROM songs s LEFT JOIN artists a ON a.id=s.artist_id WHERE s.id=?",
                 (p["song_id"],)) if p["song_id"] else None
    sc = db.q1("SELECT COUNT(*) n, SUM(status IN ('done','fallback')) d, SUM(status='failed') f FROM scenes WHERE project_id=?", (p["id"],))
    active = db.q1("SELECT provider_id FROM generation_jobs WHERE project_id=? ORDER BY id DESC LIMIT 1", (p["id"],))
    outputs = json.loads(p["outputs_json"] or "{}")
    thumb = outputs.get("thumbnail") or (song and song["cover_path"])
    if not thumb:
        first = db.q1("SELECT a.path FROM scenes s JOIN visual_assets a ON a.id=s.asset_id WHERE s.project_id=? ORDER BY s.idx LIMIT 1", (p["id"],))
        thumb = first and first["path"]
    return {"id": p["id"], "title": p["title"], "artist": song and song["artist"], "duration": song and song["duration"],
            "aesthetic": p["aesthetic"], "concept": p["concept"], "stage": p["stage"], "status": p["status"],
            "status_message": p["status_message"], "progress": pipeline.progress(p), "scenes_total": sc["n"],
            "scenes_done": sc["d"] or 0, "scenes_failed": sc["f"] or 0, "active_provider": active and active["provider_id"],
            "spent_usd": p["spent_usd"], "max_spend_usd": p["max_spend_usd"], "quality_score": p["quality_score"],
            "approved_at": p["approved_at"], "album_id": p["album_id"], "artwork_url": _url(thumb), "resolution": p["resolution"],
            "lip_sync_status": p["lip_sync_status"], "updated_at": p["updated_at"],
            "errors": db.q1("SELECT COUNT(*) n FROM error_logs WHERE project_id=?", (p["id"],))["n"]}


@app.get("/api/projects", dependencies=[Depends(auth)])
def list_projects() -> list[dict]:
    return [_project_card(p) for p in db.q("SELECT * FROM video_projects ORDER BY id DESC")]


@app.get("/api/projects/{pid}", dependencies=[Depends(auth)])
def get_project(pid: int) -> dict:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (pid,))
    if not p:
        raise HTTPException(404)
    card = _project_card(p)
    scenes = db.q("""SELECT s.*, a.path asset_path, a.provider asset_provider, a.native_ai FROM scenes s
                     LEFT JOIN visual_assets a ON a.id=s.asset_id WHERE s.project_id=? ORDER BY s.idx""", (pid,))
    for s in scenes:
        s["thumb_url"] = _url(s.pop("asset_path"))
    qa = db.q1("SELECT * FROM quality_assessments WHERE project_id=? ORDER BY id DESC LIMIT 1", (pid,))
    outputs = json.loads(p["outputs_json"] or "{}")
    song = db.q1("SELECT * FROM songs WHERE id=?", (p["song_id"],)) if p["song_id"] else None
    ana = None
    if song and song["analysis_path"]:
        a = load_analysis(song)
        ana = {k: a[k] for k in ("duration", "bpm", "key", "sections", "hooks", "sections_note")}
        ana["lyrics_source"] = a["lyrics"]["source"]
        ana["beats_count"] = len(a["beats"])
        ana["energy_curve"] = a["energy_curve"]
    chars = db.q("SELECT c.*, va.path ref_path FROM characters c LEFT JOIN visual_assets va ON va.id=c.reference_asset_id WHERE c.artist_id=?",
                 (song["artist_id"],)) if song else []
    return {**card, "agents": db.q("SELECT agent,status,message,started_at,finished_at FROM agent_jobs WHERE project_id=?", (pid,)),
            "scenes": scenes, "treatment": json.loads(p["treatment_json"] or "null"), "analysis": ana,
            "characters": [{**{k: c[k] for k in ("id", "name", "role", "description", "wardrobe", "seed")}, "sheet_url": _url(c["ref_path"])} for c in chars],
            "quality": json.loads(qa["report_json"]) if qa else None,
            "outputs": {k: _url(v) for k, v in outputs.items()},
            "audio_url": _url(song["file_path"]) if song else None,
            "errors_list": db.q("SELECT source,message,created_at FROM error_logs WHERE project_id=? ORDER BY id DESC LIMIT 20", (pid,)),
            "tasks": db.q("SELECT kind,status,attempts,error FROM tasks WHERE project_id=? AND status IN ('queued','running','failed') ORDER BY id", (pid,)),
            "generation_spend": db.q1("SELECT COALESCE(SUM(cost_usd),0) s, COUNT(*) n FROM generation_jobs WHERE project_id=? AND status='done'", (pid,))}


@app.post("/api/projects/{pid}/generate", dependencies=[Depends(auth)])
def generate(pid: int) -> dict:
    try:
        pipeline.start(pid)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    return {"ok": True}


@app.post("/api/projects/{pid}/pause", dependencies=[Depends(auth)])
def pause(pid: int) -> dict:
    db.ex("UPDATE video_projects SET status='paused', status_message='Paused by you' WHERE id=?", (pid,))
    db.emit(pid, "stage", status="paused")
    return {"ok": True}


@app.post("/api/projects/{pid}/resume", dependencies=[Depends(auth)])
def resume(pid: int) -> dict:
    db.ex("UPDATE video_projects SET status='running', status_message='Resumed' WHERE id=?", (pid,))
    db.emit(pid, "stage", status="running")
    return {"ok": True}


@app.post("/api/projects/{pid}/cancel", dependencies=[Depends(auth)])
def cancel(pid: int) -> dict:
    n = db.ex("UPDATE tasks SET status='cancelled' WHERE project_id=? AND status='queued'", (pid,))
    db.ex("UPDATE video_projects SET status='idle', status_message='Cancelled' WHERE id=?", (pid,))
    return {"ok": True, "n": n}


@app.post("/api/projects/{pid}/retry", dependencies=[Depends(auth)])
def retry(pid: int) -> dict:
    with db.tx() as c:
        n = c.execute("UPDATE tasks SET status='queued', attempts=0, error=NULL, run_after=datetime('now') WHERE project_id=? AND status='failed'", (pid,)).rowcount
    db.ex("UPDATE video_projects SET status='running', status_message='Retrying failed tasks' WHERE id=?", (pid,))
    return {"ok": True, "requeued": n}


@app.post("/api/projects/{pid}/rerender", dependencies=[Depends(auth)])
def rerender(pid: int) -> dict:
    db.ex("UPDATE video_projects SET approved_at=NULL, status='running' WHERE id=?", (pid,))
    pipeline.set_stage(pid, "EDITING", msg="Re-render requested")
    pipeline.enqueue(pid, "edit")
    return {"ok": True}


@app.put("/api/projects/{pid}/treatment", dependencies=[Depends(auth)])
def put_treatment(pid: int, body: dict = Body(...)) -> dict:
    """Use a treatment authored by you (or Claude Code) instead of the rule-based director."""
    cur = json.loads(db.q1("SELECT treatment_json FROM video_projects WHERE id=?", (pid,))["treatment_json"] or "{}")
    cur.update(body)
    cur["authored_by"] = "user"
    db.ex("UPDATE video_projects SET treatment_json=?, concept=COALESCE(?,concept) WHERE id=?", (json.dumps(cur), body.get("concept"), pid))
    return {"ok": True}


EDITABLE = {"image_prompt", "video_prompt", "negative_prompt", "camera_move", "transition", "provider", "character_move", "lyrics"}


@app.patch("/api/scenes/{sid}", dependencies=[Depends(auth)])
def edit_scene(sid: int, body: dict = Body(...)) -> dict:
    fields = {k: v for k, v in body.items() if k in EDITABLE}
    if not fields:
        raise HTTPException(400, f"Editable fields: {sorted(EDITABLE)}")
    db.ex(f"UPDATE scenes SET {', '.join(f'{k}=?' for k in fields)}, updated_at=datetime('now') WHERE id=?", (*fields.values(), sid))
    s = db.q1("SELECT project_id FROM scenes WHERE id=?", (sid,))
    db.ex("UPDATE video_projects SET approved_at=NULL WHERE id=?", (s["project_id"],))
    db.emit(s["project_id"], "scene", scene_id=sid, status="edited")
    return db.q1("SELECT * FROM scenes WHERE id=?", (sid,))


@app.post("/api/scenes/{sid}/regenerate", dependencies=[Depends(auth)])
def regenerate_scene(sid: int, body: dict = Body(default={})) -> dict:
    s = db.q1("SELECT * FROM scenes WHERE id=?", (sid,))
    new_seed = body.get("new_seed", True)
    ref = json.loads(s["reference_assets"] or "{}")
    ref.pop("reuse_scene_idx", None)  # an explicitly regenerated scene gets its own still
    db.ex("UPDATE scenes SET status='pending', seed=seed+?, reference_assets=?, updated_at=datetime('now') WHERE id=?",
          (1000 if new_seed else 0, json.dumps(ref), sid))
    db.ex("UPDATE video_projects SET approved_at=NULL, status='running' WHERE id=?", (s["project_id"],))
    pipeline.set_stage(s["project_id"], "SCENE_GENERATION", msg=f"Regenerating scene {s['idx'] + 1}")
    pipeline.enqueue(s["project_id"], "gen_scene", {"scene_id": sid}, max_attempts=3)
    return {"ok": True}


@app.post("/api/scenes/{sid}/replace", dependencies=[Depends(auth)])
async def replace_scene(sid: int, image: UploadFile = File(...)) -> dict:
    s = db.q1("SELECT * FROM scenes WHERE id=?", (sid,))
    from PIL import Image
    tmp = await _save_upload(image)
    try:
        im = Image.open(tmp).convert("RGB")
    except Exception as e:  # noqa: BLE001
        raise HTTPException(400, "Not an image") from e
    dst = config.DATA_DIR / "assets" / f"p{s['project_id']}" / f"replace_{sid}_{uuid.uuid4().hex[:6]}.jpg"
    im.save(dst, quality=94)
    tmp.unlink(missing_ok=True)
    aid = db.ex("INSERT INTO visual_assets(project_id,kind,path,provider,native_ai,width,height) VALUES(?,?,?,?,0,?,?)",
                (s["project_id"], "user_upload", str(dst.relative_to(config.DATA_DIR)), "user_upload", im.width, im.height))
    db.ex("UPDATE scenes SET asset_id=?, status='done', updated_at=datetime('now') WHERE id=?", (aid, sid))
    return rerender(s["project_id"])


@app.post("/api/projects/{pid}/reorder", dependencies=[Depends(auth)])
def reorder(pid: int, body: dict = Body(...)) -> dict:
    """Reorder scene visuals while keeping cuts locked to the beat grid (timing slots stay)."""
    order = body["scene_ids"]
    scenes = db.q("SELECT * FROM scenes WHERE project_id=? ORDER BY idx", (pid,))
    if sorted(order) != sorted(s["id"] for s in scenes):
        raise HTTPException(400, "scene_ids must be a permutation of the project's scenes")
    by_id = {s["id"]: s for s in scenes}
    content = ["lyrics", "character", "location", "camera_move", "character_move", "image_prompt", "video_prompt", "negative_prompt",
               "provider", "reference_assets", "seed", "asset_id", "status", "act"]
    with db.tx() as c:
        for slot, sid in zip(scenes, order):
            src = by_id[sid]
            c.execute(f"UPDATE scenes SET {', '.join(f'{k}=?' for k in content)} WHERE id=?", (*[src[k] for k in content], slot["id"]))
    return rerender(pid)


@app.post("/api/projects/{pid}/approve", dependencies=[Depends(auth)])
def approve(pid: int) -> dict:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (pid,))
    if p["stage"] not in ("READY_FOR_APPROVAL", "PUBLISHING", "PUBLISHED"):
        raise HTTPException(409, "Only videos that passed QC can be approved")
    db.ex("UPDATE video_projects SET approved_at=datetime('now') WHERE id=?", (pid,))
    pipeline.set_agent(pid, "distribution", "idle", "Approved — ready to publish")
    db.emit(pid, "approved")
    return {"ok": True}


@app.post("/api/approve", dependencies=[Depends(auth)])
def approve_batch(body: dict = Body(...)) -> dict:
    out = {}
    for pid in body.get("project_ids", []):
        try:
            approve(pid)
            out[pid] = "approved"
        except HTTPException as e:
            out[pid] = e.detail
    return out


# ------------------------------------------------------------------ library
@app.get("/api/library", dependencies=[Depends(auth)])
def library() -> list[dict]:
    rows = db.q("""SELECT p.*, s.title song_title, s.duration, s.created_at released, a.name artist, al.title album
                   FROM video_projects p JOIN songs s ON s.id=p.song_id LEFT JOIN artists a ON a.id=s.artist_id
                   LEFT JOIN albums al ON al.id=p.album_id WHERE p.master_path IS NOT NULL ORDER BY a.name, al.title, s.track_no, p.id DESC""")
    out = []
    for r in rows:
        o = json.loads(r["outputs_json"])
        out.append({"id": r["id"], "title": r["song_title"], "artist": r["artist"], "album": r["album"], "released": r["released"],
                    "duration": r["duration"], "resolution": r["resolution"], "quality_score": r["quality_score"],
                    "spent_usd": r["spent_usd"], "approved_at": r["approved_at"], "stage": r["stage"],
                    "video_url": _url(o.get("master_16x9")), "thumbnail_url": _url(o.get("thumbnail")),
                    "downloads": {k: _url(v) for k, v in o.items()}})
    return out


@app.get("/api/projects/{pid}/package", dependencies=[Depends(auth)])
def package(pid: int) -> dict:
    return {"url": _url(distribution.build_package(pid))}


# ------------------------------------------------------------------ distribution
@app.get("/api/accounts", dependencies=[Depends(auth)])
def accounts() -> list[dict]:
    rows = {r["platform"]: r for r in db.q("SELECT id,platform,account_name,status,permissions,updated_at FROM connected_accounts")}
    out = []
    for plat, spec in distribution.PLATFORMS.items():
        key = "youtube" if plat.startswith("youtube") else plat
        r = rows.get(key)
        status = r["status"] if r else ("plugin" if plat == "wordpress" else "not_connected" if spec["direct"] else "manual_only")
        out.append({"platform": plat, "label": spec["label"], "status": status, "account_name": r and r["account_name"],
                    "permissions": r and r["permissions"], "direct_method": spec["direct"], "requirement": spec.get("why")})
    return out


@app.post("/api/accounts/{platform}", dependencies=[Depends(auth)])
def save_account(platform: str, body: dict = Body(...)) -> dict:
    if platform != "youtube":
        raise HTTPException(400, "Only YouTube direct OAuth is implemented; other platforms use ready-to-upload packages")
    cred = {"client_id": body["client_id"], "client_secret": body["client_secret"]}
    db.ex("""INSERT INTO connected_accounts(platform,status,credentials_enc) VALUES('youtube','pending_oauth',?)
             ON CONFLICT(platform) DO UPDATE SET credentials_enc=excluded.credentials_enc, status='pending_oauth'""",
          (security.encrypt_json(cred),))
    return {"auth_url": youtube.auth_url(), "redirect_uri": youtube.redirect_uri()}


@app.get("/oauth/youtube/callback", response_class=HTMLResponse)
def yt_callback(code: str = "", state: str = "", error: str = "") -> str:
    if error:
        return f"<h1>Authorization cancelled</h1><p>{error}</p>"
    try:
        youtube.exchange(code, state)
    except Exception as e:  # noqa: BLE001
        db.log_error(None, "oauth_youtube", str(e))
        return "<h1>YouTube authorization failed</h1><p>See the dashboard error log.</p>"
    return "<h1>YouTube connected</h1><p>You can close this tab and return to the Command Center.</p>"


@app.get("/api/publishing", dependencies=[Depends(auth)])
def publishing(project_id: int | None = None) -> dict:
    if project_id:
        distribution.ensure_jobs(project_id)
    rows = db.q("SELECT * FROM publishing_jobs WHERE (? IS NULL OR project_id=?) ORDER BY project_id DESC, id", (project_id, project_id))
    meta = distribution.metadata(project_id) if project_id else None
    return {"jobs": rows, "metadata": meta}


@app.patch("/api/publishing/{jid}", dependencies=[Depends(auth)])
def edit_publishing(jid: int, body: dict = Body(...)) -> dict:
    fields = {k: v for k, v in body.items() if k in ("title", "caption", "hashtags", "description", "output")}
    db.ex(f"UPDATE publishing_jobs SET {', '.join(f'{k}=?' for k in fields)}, updated_at=datetime('now') WHERE id=? AND status<>'published'",
          (*fields.values(), jid))
    return db.q1("SELECT * FROM publishing_jobs WHERE id=?", (jid,))


@app.post("/api/projects/{pid}/publish", dependencies=[Depends(auth)])
def publish(pid: int, body: dict = Body(...)) -> dict:
    plats = body.get("platforms") or []
    if body.get("all_authorized"):
        plats = [a["platform"] for a in accounts() if a["status"] in ("connected", "plugin")]
    try:
        jobs = distribution.publish(pid, plats)
    except distribution.ApprovalRequired as e:
        raise HTTPException(403, str(e)) from e
    wp = next((j for j in jobs if j["platform"] == "wordpress" and j["status"] == "queued"), None)
    src = None
    if wp:
        p = db.q1("SELECT outputs_json FROM video_projects WHERE id=?", (pid,))
        src = {"job_id": wp["id"], "url": security.media_url(json.loads(p["outputs_json"])[wp["output"]], ttl=1800)}
    return {"jobs": jobs, "wordpress_source": src}


@app.post("/api/publishing/{jid}/retry", dependencies=[Depends(auth)])
def retry_publish(jid: int) -> dict:
    j = db.q1("SELECT * FROM publishing_jobs WHERE id=?", (jid,))
    db.ex("UPDATE publishing_jobs SET status='draft', error=NULL WHERE id=? AND status<>'published'", (jid,))
    return publish(j["project_id"], {"platforms": [j["platform"]]})


@app.post("/api/publishing/{jid}/complete", dependencies=[Depends(auth)])
def complete_publish(jid: int, body: dict = Body(...)) -> dict:
    """Called by the WordPress plugin after it sideloads the video into the media library."""
    j = db.q1("SELECT * FROM publishing_jobs WHERE id=?", (jid,))
    if not j or j["status"] not in ("queued", "uploading"):
        raise HTTPException(409, "Job not awaiting completion")
    if body.get("error"):
        db.ex("UPDATE publishing_jobs SET status='failed', error=? WHERE id=?", (body["error"][:1000], jid))
    else:
        distribution.complete(jid, body["url"])
    return db.q1("SELECT * FROM publishing_jobs WHERE id=?", (jid,))


# ------------------------------------------------------------------ AI resources
@app.get("/api/providers", dependencies=[Depends(auth)])
def providers(refresh: bool = False) -> dict:
    if refresh:
        for r in db.q("SELECT id FROM generation_providers"):
            registry.refresh_health(r["id"], force=True)
    return {"providers": registry.provider_overview(), "emergency_stop": db.get_setting("emergency_stop", False),
            "total_spent_usd": db.q1("SELECT COALESCE(SUM(cost_usd),0) s FROM generation_jobs")["s"],
            "jobs_today": db.q1("SELECT COUNT(*) n FROM generation_jobs WHERE date(created_at)=date('now')")["n"],
            "refused_today": db.q1("SELECT COUNT(*) n FROM generation_jobs WHERE status='refused' AND date(created_at)=date('now')")["n"]}


@app.patch("/api/providers/{prov}", dependencies=[Depends(auth)])
def toggle_provider(prov: str, body: dict = Body(...)) -> dict:
    if "enabled" in body:
        db.ex("UPDATE generation_providers SET enabled=? WHERE id=?", (int(bool(body["enabled"])), prov))
    if "priority" in body:
        db.ex("UPDATE generation_providers SET priority=? WHERE id=?", (int(body["priority"]), prov))
    return db.q1("SELECT * FROM generation_providers WHERE id=?", (prov,))


@app.post("/api/providers/{prov}/status", dependencies=[Depends(auth)])
def record_provider_status(prov: str, body: dict = Body(...)) -> dict:
    """Record an observation made through an MCP tool (e.g. Higgsfield balance) for catalog-only providers."""
    db.ex("UPDATE generation_providers SET status=?, status_detail=?, checked_at=datetime('now') WHERE id=? AND callable_from_worker=0",
          (body["status"], body.get("detail", ""), prov))
    return db.q1("SELECT * FROM generation_providers WHERE id=?", (prov,))


@app.post("/api/emergency-stop", dependencies=[Depends(auth)])
def emergency_stop(body: dict = Body(...)) -> dict:
    on = bool(body.get("on", True))
    db.set_setting("emergency_stop", on)
    if not on:
        db.ex("UPDATE video_projects SET status='running', status_message='Generation resumed' WHERE status='waiting_compute'")
    db.emit(None, "emergency_stop", on=on)
    return {"emergency_stop": on}


@app.get("/api/settings", dependencies=[Depends(auth)])
def get_settings() -> dict:
    return {"require_approval": db.get_setting("require_approval", True), "youtube_privacy": db.get_setting("youtube_privacy", "private")}


@app.patch("/api/settings", dependencies=[Depends(auth)])
def patch_settings(body: dict = Body(...)) -> dict:
    if "youtube_privacy" in body and body["youtube_privacy"] in ("private", "unlisted", "public"):
        db.set_setting("youtube_privacy", body["youtube_privacy"])
    if "require_approval" in body:
        db.set_setting("require_approval", bool(body["require_approval"]))
    return get_settings()


# ------------------------------------------------------------------ live events + media
@app.get("/api/stream-url", dependencies=[Depends(auth)])
def stream_url(project_id: int | None = None) -> dict:
    res = f"sse:{project_id or 'all'}"
    s = security.sign(res, 4 * 3600)
    last = db.q1("SELECT COALESCE(MAX(id),0) m FROM events")["m"]
    q = f"project_id={project_id}&" if project_id else ""
    return {"url": f"{config.PUBLIC_BASE_URL}/events?{q}after={last}&exp={s['exp']}&sig={s['sig']}"}


@app.get("/events")
async def events(request: Request, exp: int, sig: str, project_id: int | None = None, after: int = 0) -> StreamingResponse:
    if not security.verify(f"sse:{project_id or 'all'}", exp, sig):
        raise HTTPException(403, "Bad signature")
    last_id = int(request.headers.get("last-event-id") or after)

    async def gen():
        nonlocal last_id
        yield "retry: 3000\n\n"
        idle = 0
        while not await request.is_disconnected():
            rows = db.q("SELECT * FROM events WHERE id>? AND (? IS NULL OR project_id=? OR project_id IS NULL) ORDER BY id LIMIT 200",
                        (last_id, project_id, project_id))
            for r in rows:
                last_id = r["id"]
                yield f"id: {r['id']}\nevent: {r['type']}\ndata: {json.dumps({'project_id': r['project_id'], **json.loads(r['data'])})}\n\n"
            idle = 0 if rows else idle + 1
            if idle and idle % 30 == 0:
                yield ": keepalive\n\n"
            await asyncio.sleep(0.5)

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/media/{rel:path}")
def media_file(rel: str, exp: int = Query(...), sig: str = Query(...), download: int = 0) -> FileResponse:
    if not security.verify("media:" + rel, exp, sig):
        raise HTTPException(403, "Bad or expired signature")
    path = (config.DATA_DIR / rel).resolve()
    if config.DATA_DIR not in path.parents or not path.is_file():
        raise HTTPException(404)
    return FileResponse(path, filename=path.name if download else None)
