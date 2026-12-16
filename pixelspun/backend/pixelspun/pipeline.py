"""Persistent production state machine + task-queue worker.

IMPORTED → ANALYZING → CREATIVE_DIRECTION → STORYBOARD → CHARACTER_GENERATION →
SCENE_GENERATION → EDITING → QUALITY_CONTROL → READY_FOR_APPROVAL → PUBLISHING → PUBLISHED

Every transition is written to SQLite and emitted as an event; the dashboard only shows
what these rows say. Tasks survive restarts (running tasks are re-queued on boot).
"""
from __future__ import annotations

import json
import threading
import time
import traceback

from . import config, db
from .agents import analysis, director, distribution, editor, qc, storyboard, visuals
from .providers import registry
from .providers.base import ProviderUnavailable

STAGES = ["IMPORTED", "ANALYZING", "CREATIVE_DIRECTION", "STORYBOARD", "CHARACTER_GENERATION", "SCENE_GENERATION",
          "EDITING", "QUALITY_CONTROL", "READY_FOR_APPROVAL", "PUBLISHING", "PUBLISHED"]
AGENTS = [("suno_import", "Suno Import"), ("music_intelligence", "Music Intelligence"), ("creative_director", "Creative Director"),
          ("storyboard", "Storyboard Director"), ("visual_production", "AI Visual Production"), ("video_editor", "Autonomous Video Editor"),
          ("quality_control", "Quality Control"), ("distribution", "Distribution")]
TASK_AGENT = {"analyze": "music_intelligence", "direct": "creative_director", "storyboard": "storyboard",
              "characters": "visual_production", "gen_scene": "visual_production", "edit": "video_editor", "qc": "quality_control",
              "publish_youtube": "distribution", "album_trailer": "video_editor"}
TASK_STAGE = {"analyze": "ANALYZING", "direct": "CREATIVE_DIRECTION", "storyboard": "STORYBOARD", "characters": "CHARACTER_GENERATION",
              "gen_scene": "SCENE_GENERATION", "edit": "EDITING", "qc": "QUALITY_CONTROL"}
GEN_TASKS = {"characters", "gen_scene"}


def set_agent(pid: int, agent: str, status: str, message: str = "") -> None:
    db.ex("""INSERT INTO agent_jobs(project_id,agent,status,message,started_at) VALUES(?,?,?,?,datetime('now'))
             ON CONFLICT(project_id,agent) DO UPDATE SET status=excluded.status, message=excluded.message,
               started_at=CASE WHEN excluded.status='working' THEN datetime('now') ELSE agent_jobs.started_at END,
               finished_at=CASE WHEN excluded.status IN ('completed','failed') THEN datetime('now') ELSE NULL END""",
          (pid, agent, status, message[:500]))
    db.emit(pid, "agent", agent=agent, status=status, message=message[:300])


def set_stage(pid: int, stage: str, status: str | None = None, msg: str | None = None) -> None:
    db.ex("UPDATE video_projects SET stage=?, status=COALESCE(?,status), status_message=COALESCE(?,status_message), updated_at=datetime('now') WHERE id=?",
          (stage, status, msg, pid))
    db.emit(pid, "stage", stage=stage, status=status, message=msg)


def enqueue(pid: int | None, kind: str, payload: dict | None = None, max_attempts: int = 3, delay_s: int = 0) -> int:
    return db.ex("INSERT INTO tasks(project_id,kind,payload,max_attempts,run_after) VALUES(?,?,?,?,datetime('now',?))",
                 (pid, kind, json.dumps(payload or {}), max_attempts, f"+{delay_s} seconds"))


def create_project(song_id: int, *, aesthetic: str, brief: str = "", aspect: str = "16:9", resolution: str = "1080p",
                   lip_sync: bool = False, captions: bool = True, max_spend: float = 0.0, album_id: int | None = None,
                   title: str | None = None) -> int:
    song = db.q1("SELECT * FROM songs WHERE id=?", (song_id,))
    pid = db.ex("""INSERT INTO video_projects(song_id,album_id,title,aesthetic,creative_brief,aspect,resolution,lip_sync,captions,max_spend_usd)
                   VALUES(?,?,?,?,?,?,?,?,?,?)""", (song_id, album_id, title or song["title"], aesthetic, brief, aspect, resolution,
                                                     int(lip_sync), int(captions), float(max_spend)))
    for key, _ in AGENTS:
        set_agent(pid, key, "idle")
    set_agent(pid, "suno_import", "completed", f"Imported {song['title']} ({song['duration']:.1f}s, {song['format']})")
    db.emit(pid, "project", action="created")
    return pid


def start(pid: int) -> None:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (pid,))
    if not p["song_id"]:
        raise ValueError("Project has no audio yet — upload the song first")
    db.ex("UPDATE tasks SET status='cancelled' WHERE project_id=? AND status='queued'", (pid,))
    set_stage(pid, "ANALYZING", "running", "Queued for analysis")
    enqueue(pid, "analyze")


def progress(p: dict) -> float:
    stage = p["stage"]
    base = {"IMPORTED": 0, "ANALYZING": 3, "CREATIVE_DIRECTION": 10, "STORYBOARD": 14, "CHARACTER_GENERATION": 18,
            "SCENE_GENERATION": 22, "EDITING": 70, "QUALITY_CONTROL": 92, "READY_FOR_APPROVAL": 100, "PUBLISHING": 100, "PUBLISHED": 100}[stage]
    if stage == "SCENE_GENERATION":
        r = db.q1("SELECT COUNT(*) n, SUM(status IN ('done','fallback')) d FROM scenes WHERE project_id=?", (p["id"],))
        base += 48 * ((r["d"] or 0) / r["n"]) if r["n"] else 0
    elif stage == "EDITING":
        base += 22 * (p.get("edit_progress") or 0)
    return round(base, 1)


# ---------------------------------------------------------------- task handlers
def _h_analyze(pid: int, payload: dict) -> None:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (pid,))
    ana = analysis.analyze_song(p["song_id"], payload.get("whisper_model"))
    set_agent(pid, "music_intelligence", "completed",
              f"{ana['bpm']:.0f} BPM, {ana['key']}, {len(ana['beats'])} beats, {len(ana['sections'])} sections, "
              f"lyrics: {ana['lyrics']['source']} ({len(ana['lyrics']['segments'])} lines)")
    set_stage(pid, "CREATIVE_DIRECTION", msg="Writing treatment")
    enqueue(pid, "direct")


def _h_direct(pid: int, payload: dict) -> None:
    t = director.create_treatment(pid)
    set_agent(pid, "creative_director", "completed", f"{len(t['acts'])} acts, {len(t['characters'])} characters, {len(t['locations'])} locations")
    set_stage(pid, "STORYBOARD", msg="Building beat-aligned storyboard")
    enqueue(pid, "storyboard")


def _h_storyboard(pid: int, payload: dict) -> None:
    sc = storyboard.build_storyboard(pid)
    set_agent(pid, "storyboard", "completed", f"{len(sc)} scenes on the beat grid")
    p = db.q1("SELECT lip_sync FROM video_projects WHERE id=?", (pid,))
    if p["lip_sync"]:
        db.ex("UPDATE video_projects SET lip_sync_status=? WHERE id=?",
              ("skipped: lip-sync needs a GPU lip-sync model (e.g. LatentSync/Wav2Lip) on the ComfyUI worker — none attached", pid))
    set_stage(pid, "CHARACTER_GENERATION", msg="Generating character reference sheets")
    enqueue(pid, "characters", max_attempts=4)


def _h_characters(pid: int, payload: dict) -> None:
    sheets = visuals.character_sheets(pid)
    set_agent(pid, "visual_production", "working", f"{len(sheets)} character sheets ready; generating scenes")
    set_stage(pid, "SCENE_GENERATION", msg="Generating scenes")
    for s in db.q("SELECT id, reference_assets FROM scenes WHERE project_id=? AND status NOT IN ('done') ORDER BY idx", (pid,)):
        if "reuse_scene_idx" in json.loads(s["reference_assets"] or "{}"):
            db.ex("UPDATE scenes SET status='reuse_pending' WHERE id=?", (s["id"],))
        else:
            enqueue(pid, "gen_scene", {"scene_id": s["id"]}, max_attempts=4)
    _maybe_edit(pid)


def _resolve_reuse(pid: int) -> None:
    by_idx = {s["idx"]: s for s in db.q("SELECT * FROM scenes WHERE project_id=?", (pid,))}
    for s in by_idx.values():
        if s["status"] != "reuse_pending":
            continue
        src = by_idx.get(json.loads(s["reference_assets"])["reuse_scene_idx"])
        if src and src["status"] in ("done", "fallback") and src["asset_id"]:
            db.ex("UPDATE scenes SET asset_id=?, status=?, updated_at=datetime('now') WHERE id=?", (src["asset_id"], src["status"], s["id"]))
            db.emit(pid, "scene", scene_id=s["id"], idx=s["idx"], status=src["status"], reused_from=src["idx"])


def _maybe_edit(pid: int) -> None:
    _resolve_reuse(pid)
    r = db.q1("SELECT COUNT(*) n, SUM(status IN ('done','fallback')) d FROM scenes WHERE project_id=?", (pid,))
    pending = db.q1("SELECT COUNT(*) n FROM tasks WHERE project_id=? AND kind='gen_scene' AND status IN ('queued','running')", (pid,))["n"]
    if r["n"] and r["d"] == r["n"] and pending == 0:
        with db.tx() as c:
            exists = c.execute("SELECT 1 FROM tasks WHERE project_id=? AND kind='edit' AND status='queued'", (pid,)).fetchone()
            if not exists:
                c.execute("INSERT INTO tasks(project_id,kind) VALUES(?, 'edit')", (pid,))
        fb = db.q1("SELECT COUNT(*) n FROM scenes WHERE project_id=? AND status='fallback'", (pid,))["n"]
        set_agent(pid, "visual_production", "completed", f"{r['n']} scenes ready ({r['n'] - fb} AI, {fb} motion-graphics fallback)")
        set_stage(pid, "EDITING", msg="Assembling video")


def _h_gen_scene(pid: int, payload: dict) -> None:
    visuals.generate_scene(payload["scene_id"])


def _h_edit(pid: int, payload: dict) -> None:
    set_stage(pid, "EDITING", msg="Rendering scene clips")
    db.ex("UPDATE video_projects SET edit_progress=0 WHERE id=?", (pid,))

    def prog(done: int, total: int) -> None:
        db.ex("UPDATE video_projects SET edit_progress=?, status_message=? WHERE id=?", (done / total * 0.7, f"Rendered scene {done}/{total}", pid))
        db.emit(pid, "edit_progress", done=done, total=total)

    outs = editor.edit_project(pid, prog)
    db.ex("UPDATE video_projects SET edit_progress=1 WHERE id=?", (pid,))
    set_agent(pid, "video_editor", "completed", f"Exported {len(outs)} deliverables")
    set_stage(pid, "QUALITY_CONTROL", msg="Measuring rendered output")
    enqueue(pid, "qc")


def _h_qc(pid: int, payload: dict) -> None:
    rep = qc.assess(pid)
    regen_round = payload.get("round", 0)
    fallback = db.q("SELECT id FROM scenes WHERE project_id=? AND status IN ('fallback','failed')", (pid,))
    ai_up = any(registry.refresh_health(r["id"], force=True).get("status") == "available"
                for r in db.q("SELECT id FROM generation_providers WHERE kind='image' AND enabled=1 AND callable_from_worker=1"))
    if fallback and ai_up and regen_round < 1 and not db.get_setting("emergency_stop", False):
        set_agent(pid, "quality_control", "working", f"Score {rep['score']} — regenerating {len(fallback)} fallback scenes with AI")
        set_stage(pid, "SCENE_GENERATION", msg="QC: regenerating defective scenes")
        for s in fallback:
            db.ex("UPDATE scenes SET status='pending', asset_id=NULL WHERE id=?", (s["id"],))
            enqueue(pid, "gen_scene", {"scene_id": s["id"], "qc_round": regen_round + 1}, max_attempts=2)
        return
    set_agent(pid, "quality_control", "completed", f"Score {rep['score']}/100 (target 85) — {len(rep['requires_human_review'])} items need your review")
    distribution.ensure_jobs(pid)
    set_agent(pid, "distribution", "requires_approval", "Approve the video in the Library to unlock publishing")
    set_stage(pid, "READY_FOR_APPROVAL", "done", f"QC {rep['score']}/100 — awaiting your approval")
    p = db.q1("SELECT album_id FROM video_projects WHERE id=?", (pid,))
    if p["album_id"]:
        from .album import maybe_trailer
        maybe_trailer(p["album_id"])


def _h_publish_youtube(pid: int, payload: dict) -> None:
    set_agent(pid, "distribution", "working", "Uploading to YouTube")
    distribution.run_youtube_job(payload["job_id"])
    set_agent(pid, "distribution", "completed", "YouTube upload complete")


def _h_album_trailer(pid: int | None, payload: dict) -> None:
    from .album import build_trailer
    build_trailer(payload["album_id"])


HANDLERS = {"analyze": _h_analyze, "direct": _h_direct, "storyboard": _h_storyboard, "characters": _h_characters,
            "gen_scene": _h_gen_scene, "edit": _h_edit, "qc": _h_qc, "publish_youtube": _h_publish_youtube,
            "album_trailer": _h_album_trailer}


# ---------------------------------------------------------------- worker
def claim(kinds_excluded: set[str]) -> dict | None:
    estop = db.get_setting("emergency_stop", False)
    excl = set(kinds_excluded) | (GEN_TASKS if estop else set())
    ph = ",".join("?" * len(excl)) or "''"
    with db.tx() as c:
        row = c.execute(f"""UPDATE tasks SET status='running', attempts=attempts+1, updated_at=datetime('now')
            WHERE id = (SELECT t.id FROM tasks t LEFT JOIN video_projects p ON p.id=t.project_id
                        WHERE t.status='queued' AND t.run_after<=datetime('now') AND t.kind NOT IN ({ph})
                          AND (p.id IS NULL OR p.status NOT IN ('paused'))
                        ORDER BY CASE t.kind WHEN 'gen_scene' THEN 1 ELSE 0 END, t.id LIMIT 1)
            RETURNING *""", tuple(excl)).fetchone()
    if estop:
        db.ex("""UPDATE video_projects SET status='waiting_compute', status_message='Emergency stop active — generation paused'
                 WHERE id IN (SELECT project_id FROM tasks WHERE status='queued' AND kind IN ('characters','gen_scene')) AND status='running'""")
    return dict(row) if row else None


def run_task(t: dict) -> None:
    pid, kind = t["project_id"], t["kind"]
    agent = TASK_AGENT.get(kind)
    try:
        if pid and agent and kind != "gen_scene":
            set_agent(pid, agent, "working", f"{kind} (attempt {t['attempts']})")
        if pid and kind in TASK_STAGE and kind not in ("gen_scene",):
            db.ex("UPDATE video_projects SET status='running' WHERE id=? AND status NOT IN ('paused')", (pid,))
        HANDLERS[kind](pid, json.loads(t["payload"]))
        db.ex("UPDATE tasks SET status='done', updated_at=datetime('now') WHERE id=?", (t["id"],))
        if kind == "gen_scene":
            _maybe_edit(pid)  # after marking done, so the last finisher triggers editing
    except Exception as e:  # noqa: BLE001
        tb = traceback.format_exc()
        retry = t["attempts"] < t["max_attempts"]
        wait = 20 * t["attempts"] if isinstance(e, ProviderUnavailable) else 5 * t["attempts"]
        db.ex("UPDATE tasks SET status=?, error=?, run_after=datetime('now',?), updated_at=datetime('now') WHERE id=?",
              ("queued" if retry else "failed", f"{type(e).__name__}: {e}"[:3000], f"+{wait} seconds", t["id"]))
        db.log_error(pid, kind, f"{type(e).__name__}: {e}", tb)
        if pid and agent:
            if isinstance(e, ProviderUnavailable):
                set_agent(pid, agent, "waiting_compute", str(e)[:300])
                db.ex("UPDATE video_projects SET status='waiting_compute', status_message=? WHERE id=?", (f"Waiting for compute: {str(e)[:200]}", pid))
            elif not retry:
                set_agent(pid, agent, "failed", f"{type(e).__name__}: {e}")
                db.ex("UPDATE video_projects SET status='failed', status_message=? WHERE id=?", (f"{kind} failed: {e}"[:500], pid))


class Worker:
    def __init__(self, threads: int | None = None):
        self.n = threads or max(2, config.GEN_CONCURRENCY + 1)
        self.stop = threading.Event()
        self.threads: list[threading.Thread] = []

    def recover(self) -> None:
        n = db.q1("SELECT COUNT(*) n FROM tasks WHERE status='running'")["n"]
        db.ex("UPDATE tasks SET status='queued', updated_at=datetime('now') WHERE status='running'")
        if n:
            db.emit(None, "worker", message=f"Recovered {n} interrupted tasks")

    def _loop(self, idx: int) -> None:
        # thread 0 never takes gen_scene so heavy steps never starve behind image generation
        excl = {"gen_scene"} if idx == 0 else set()
        while not self.stop.is_set():
            t = claim(excl)
            if not t:
                self.stop.wait(1.0)
                continue
            run_task(t)

    def start(self) -> None:
        db.migrate()
        self.recover()
        for i in range(self.n):
            th = threading.Thread(target=self._loop, args=(i,), daemon=True, name=f"pixelspun-worker-{i}")
            th.start()
            self.threads.append(th)

    def shutdown(self) -> None:
        self.stop.set()
        for th in self.threads:
            th.join(timeout=30)


def run_until_idle(project_id: int | None = None, timeout: float = 3600) -> None:
    """Synchronous driver used by tests/CLI: process tasks until none remain."""
    t0 = time.time()
    while time.time() - t0 < timeout:
        t = claim(set())
        if not t:
            q = db.q1("SELECT COUNT(*) n FROM tasks WHERE status='queued'")["n"]
            if not q:
                return
            time.sleep(1)
            continue
        run_task(t)
    raise TimeoutError("pipeline did not finish")


if __name__ == "__main__":
    import signal
    config.ensure_dirs()
    w = Worker()
    w.start()
    print(f"PixelSpun worker running with {w.n} threads; data in {config.DATA_DIR}")
    signal.signal(signal.SIGTERM, lambda *_: w.stop.set())
    try:
        while not w.stop.is_set():
            time.sleep(1)
    except KeyboardInterrupt:
        pass
    w.shutdown()
