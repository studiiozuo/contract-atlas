"""End-to-end: real audio file → analysis → storyboard → visuals → FFmpeg render → QC, offline."""
import json
import shutil

from fastapi.testclient import TestClient

from pixelspun import config, db, media, pipeline
from pixelspun.api import app

H = {"Authorization": "Bearer test-token"}


def test_full_pipeline_and_controls(migrated, song_file, tmp_path):
    client = TestClient(app)
    assert client.get("/api/projects").status_code == 401

    up = tmp_path / "song.mp3"
    shutil.copy(song_file, up)
    with open(up, "rb") as f:
        r = client.post("/api/songs", headers=H, files={"file": ("REG A Test.mp3", f, "audio/mpeg")},
                        data={"artist": "Test Artist", "aesthetic": "anime_premium+hiphop_cinematic", "resolution": "720p",
                              "brief": "street-level survival to an animation studio and a boardroom",
                              "lyrics": "Started on the corner\nBuilt the studio\nBoardroom calling"})
    assert r.status_code == 200, r.text
    pid = r.json()["project_id"]

    # duplicate upload detected by content hash
    with open(up, "rb") as f:
        dup = client.post("/api/songs", headers=H, files={"file": ("again.mp3", f, "audio/mpeg")}, data={})
    assert dup.json()["duplicate"] is True and dup.json()["project_id"] == pid

    pipeline.run_until_idle(timeout=900)
    d = client.get(f"/api/projects/{pid}", headers=H).json()
    assert d["stage"] == "READY_FOR_APPROVAL", d["status_message"]
    assert d["progress"] == 100
    assert {a["status"] for a in d["agents"] if a["agent"] != "distribution"} == {"completed"}

    song = db.q1("SELECT * FROM songs WHERE id=(SELECT song_id FROM video_projects WHERE id=?)", (pid,))
    ana = json.loads((config.DATA_DIR / song["analysis_path"]).read_text())
    assert 90 < ana["bpm"] < 100 and len(ana["beats"]) > 20
    assert ana["lyrics"]["source"] in ("manual_estimated_timing", "manual+whisper_timing")

    outs = json.loads(db.q1("SELECT outputs_json FROM video_projects WHERE id=?", (pid,))["outputs_json"])
    for k in ("master_16x9", "vertical_9x16", "square_1x1", "clip_15s_1", "highlight_60s", "thumbnail", "srt"):
        assert (config.DATA_DIR / outs[k]).exists(), k
    master = config.DATA_DIR / outs["master_16x9"]
    assert abs(media.duration(master) - ana["duration"]) < 0.05
    v = media.probe(config.DATA_DIR / outs["vertical_9x16"])["streams"][0]
    assert (v["width"], v["height"]) == (1080, 1920)

    q = d["quality"]
    by = {c["check"]: c for c in q["checks"]}
    assert by["beat_sync_cuts"]["score"] == by["beat_sync_cuts"]["weight"]
    assert by["audio_integrity"]["score"] == by["audio_integrity"]["weight"]
    assert by["ai_visual_coverage"]["score"] == 0  # offline → procedural fallback is reported, not hidden
    assert q["requires_human_review"]

    # signed media
    assert client.get(d["outputs"]["thumbnail"].replace("http://testserver", "")).status_code == 200
    assert client.get(f"/media/{outs['thumbnail']}?exp=9999999999&sig=bad").status_code == 403

    # approval gate
    r = client.post(f"/api/projects/{pid}/publish", headers=H, json={"platforms": ["tiktok"]})
    assert r.status_code == 403
    assert client.post(f"/api/projects/{pid}/approve", headers=H).status_code == 200
    r = client.post(f"/api/projects/{pid}/publish", headers=H, json={"platforms": ["tiktok", "wordpress"]})
    jobs = {j["platform"]: j for j in r.json()["jobs"]}
    assert jobs["tiktok"]["status"] == "manual_package"
    assert jobs["wordpress"]["status"] == "queued" and r.json()["wordpress_source"]["url"].startswith("http://testserver/media/")
    c = client.post(f"/api/publishing/{jobs['wordpress']['id']}/complete", headers=H, json={"url": "https://example.test/wp-content/v.mp4"})
    assert c.json()["status"] == "published"
    again = client.post(f"/api/projects/{pid}/publish", headers=H, json={"platforms": ["wordpress"]}).json()
    assert "duplicate upload prevented" in again["jobs"][0]["note"]
    pkg = client.get(f"/api/projects/{pid}/package", headers=H).json()["url"]
    assert client.get(pkg.replace("http://testserver", "")).status_code == 200

    # scene editing → regenerate → re-render, with checkpointed clips
    scenes = d["scenes"]
    sid = scenes[1]["id"]
    r = client.patch(f"/api/scenes/{sid}", headers=H, json={"image_prompt": "new prompt", "camera_move": "whip_pan", "transition": "flash"})
    assert r.json()["camera_move"] == "whip_pan"
    assert client.post(f"/api/scenes/{sid}/regenerate", headers=H, json={}).status_code == 200
    ids = [s["id"] for s in scenes]
    ids[0], ids[2] = ids[2], ids[0]
    assert client.post(f"/api/projects/{pid}/reorder", headers=H, json={"scene_ids": ids}).status_code == 200
    pipeline.run_until_idle(timeout=900)
    d2 = client.get(f"/api/projects/{pid}", headers=H).json()
    assert d2["stage"] == "READY_FOR_APPROVAL" and d2["approved_at"] is None  # edits require re-approval
    assert d2["scenes"][1]["camera_move"] == "whip_pan"
    assert d2["scenes"][0]["image_prompt"] == scenes[2]["image_prompt"]
    assert abs(media.duration(master) - ana["duration"]) < 0.05

    # pause blocks task claims; resume releases them
    client.post(f"/api/projects/{pid}/pause", headers=H)
    pipeline.enqueue(pid, "qc")
    assert pipeline.claim(set()) is None
    client.post(f"/api/projects/{pid}/resume", headers=H)
    t = pipeline.claim(set())
    assert t and t["kind"] == "qc"
    pipeline.run_task(t)

    # persistence: a fresh connection sees the same state
    db.reset_connection()
    assert db.q1("SELECT stage FROM video_projects WHERE id=?", (pid,))["stage"] == "READY_FOR_APPROVAL"


def test_emergency_stop_blocks_generation_tasks(migrated):
    pid = db.ex("INSERT INTO video_projects(title,aesthetic,status) VALUES('e','custom','running')")
    pipeline.enqueue(pid, "gen_scene", {"scene_id": -1})
    db.set_setting("emergency_stop", True)
    try:
        t = pipeline.claim({"edit", "qc", "analyze", "direct", "storyboard", "album_trailer", "publish_youtube"})
        assert t is None
        assert db.q1("SELECT status FROM video_projects WHERE id=?", (pid,))["status"] == "waiting_compute"
    finally:
        db.set_setting("emergency_stop", False)
        db.ex("UPDATE tasks SET status='cancelled' WHERE project_id=?", (pid,))
