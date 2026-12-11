"""End-to-end tests for the video service. Requires ffmpeg/ffprobe on PATH."""

from __future__ import annotations

import os
import shutil
import subprocess

import pytest

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")

os.environ.setdefault("RENDER_PRESET", "ultrafast")

from fastapi.testclient import TestClient  # noqa: E402

from app import captions as cap  # noqa: E402
from app.main import app  # noqa: E402


def _ff(*args: str) -> None:
    subprocess.run(["ffmpeg", "-hide_banner", "-v", "error", "-y", *args], check=True, timeout=120)


@pytest.fixture(scope="session")
def media_root(tmp_path_factory):
    root = tmp_path_factory.mktemp("media")
    src = root / "org" / "x" / "sources"
    src.mkdir(parents=True)
    enc = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p"]
    # main fixture: 12s 1280x720@30 with a 440Hz tone
    _ff("-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=12",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=12:sample_rate=48000",
        *enc, "-c:a", "aac", "-b:a", "128k", "-shortest", str(src / "a.mp4"))
    # 2s black segment followed by 4s of test pattern (+ audio with a silent gap)
    _ff("-filter_complex",
        "color=black:s=640x360:r=30:d=2[b];testsrc2=s=640x360:r=30:d=4[t];[b][t]concat=n=2:v=1:a=0[v];"
        "anullsrc=r=48000:cl=mono:d=2[s];sine=frequency=330:duration=4:sample_rate=48000[n];"
        "[s][n]concat=n=2:v=0:a=1[a]",
        "-map", "[v]", "-map", "[a]", *enc, "-c:a", "aac", str(src / "black.mp4"))
    # no audio
    _ff("-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=6", *enc, str(src / "noaudio.mp4"))
    # loud / clipping audio
    _ff("-f", "lavfi", "-i", "testsrc2=size=320x240:rate=30:duration=4",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=4:sample_rate=48000",
        "-af", "volume=20dB", *enc, "-c:a", "aac", "-shortest", str(src / "loud.mp4"))
    # garbage bytes
    (src / "garbage.mp4").write_bytes(os.urandom(64 * 1024))
    old = os.environ.get("MEDIA_ROOT")
    os.environ["MEDIA_ROOT"] = str(root)
    yield root
    if old is None:
        os.environ.pop("MEDIA_ROOT", None)
    else:
        os.environ["MEDIA_ROOT"] = old


@pytest.fixture()
def client(media_root, monkeypatch):
    monkeypatch.delenv("VIDEO_SERVICE_TOKEN", raising=False)
    return TestClient(app)


def _probe_file(path) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height",
         "-of", "json", str(path)], capture_output=True, check=True, timeout=60).stdout
    import json
    return json.loads(out)


# ---------------------------------------------------------------- health / auth / keys

def test_health(client, media_root):
    r = client.get("/health")
    assert r.status_code == 200
    j = r.json()
    assert j["ok"] is True and j["version"] == "1"
    assert j["ffmpeg"] and j["ffmpeg"][0].isdigit()
    assert j["ffprobe"] is True
    for k in ("faster_whisper", "opencv", "scenedetect", "face_detection"):
        assert isinstance(j[k], bool)
    assert j["media_root"] == os.path.realpath(media_root)


def test_token_auth(client, monkeypatch):
    monkeypatch.setenv("VIDEO_SERVICE_TOKEN", "s3cret")
    assert client.get("/health").status_code == 200
    r = client.post("/probe", json={"key": "org/x/sources/a.mp4"})
    assert r.status_code == 401 and r.json() == {"error": "unauthorized"}
    r = client.post("/probe", json={"key": "org/x/sources/a.mp4"}, headers={"X-Video-Token": "wrong"})
    assert r.status_code == 401
    r = client.post("/probe", json={"key": "org/x/sources/a.mp4"}, headers={"X-Video-Token": "s3cret"})
    assert r.status_code == 200


@pytest.mark.parametrize("key", ["../etc/passwd", "/etc/passwd", "org/../../x.mp4", "a/..", "org/x/../sources/a.mp4"])
def test_invalid_keys(client, key):
    r = client.post("/probe", json={"key": key})
    assert r.status_code == 400
    assert r.json()["error"] == "invalid_key"


def test_symlink_escape(client, media_root, tmp_path):
    outside = tmp_path / "outside.mp4"
    shutil.copy(media_root / "org/x/sources/noaudio.mp4", outside)
    link = media_root / "org/x/sources/link.mp4"
    if not link.exists():
        link.symlink_to(outside)
    r = client.post("/probe", json={"key": "org/x/sources/link.mp4"})
    assert r.status_code == 400 and r.json()["error"] == "invalid_key"


def test_missing_404(client):
    r = client.post("/probe", json={"key": "org/x/sources/nope.mp4"})
    assert r.status_code == 404 and r.json()["error"] == "not_found"


# ---------------------------------------------------------------- probe

def test_probe_ok(client):
    r = client.post("/probe", json={"key": "org/x/sources/a.mp4"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["width"] == 1280 and j["height"] == 720
    assert abs(j["duration"] - 12.0) < 0.1
    assert abs(j["fps"] - 30.0) < 0.01
    assert j["video_codec"] == "h264" and j["audio_codec"] == "aac" and j["has_audio"] is True
    assert j["size_bytes"] > 0 and "mp4" in j["format"]


def test_probe_noaudio(client):
    j = client.post("/probe", json={"key": "org/x/sources/noaudio.mp4"}).json()
    assert j["has_audio"] is False and j["audio_codec"] is None


def test_probe_invalid_video(client):
    r = client.post("/probe", json={"key": "org/x/sources/garbage.mp4"})
    assert r.status_code == 422 and r.json()["error"] == "invalid_video"


# ---------------------------------------------------------------- analyze

def test_analyze(client):
    r = client.post("/analyze", json={"key": "org/x/sources/black.mp4"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["scene_engine"] in ("ffmpeg", "pyscenedetect")
    assert isinstance(j["scenes"], list)
    assert any(abs(s - 2.0) < 0.2 for s in j["scenes"]), j["scenes"]
    assert j["silences"] and j["silences"][0]["start"] < 0.1 and abs(j["silences"][0]["end"] - 2.0) < 0.3
    assert j["loudness"]["mean_db"] is not None and j["loudness"]["max_db"] is not None


def test_analyze_noaudio(client):
    j = client.post("/analyze", json={"key": "org/x/sources/noaudio.mp4"}).json()
    assert j["silences"] == [] and j["loudness"] == {"mean_db": None, "max_db": None}


# ---------------------------------------------------------------- render

SPECIAL = r"Price {50%} off \N now \\ {\b1}bold?"


def _render(client, **over):
    body = {
        "source_key": "org/x/sources/a.mp4",
        "output_key": "org/x/renders/r1.mp4",
        "thumbnail_key": "org/x/renders/r1.jpg",
        "start": 2.0, "end": 5.0,
        "width": 1080, "height": 1920,
        "crop": {"mode": "blur", "x_center": 0.5, "zoom": 1.0},
        "captions": [
            {"start": 1.0, "end": 2.8, "text": "This changed everything", "emphasis": ["everything"]},
            {"start": 2.8, "end": 4.0, "text": SPECIAL, "emphasis": ["off"]},
            {"start": 4.0, "end": 9.0, "text": "Runs past the end"},
            {"start": 20.0, "end": 21.0, "text": "outside window"},
        ],
        "style": {"preset": "bold", "font": "Inter", "primary_color": "#F4F7FA",
                  "highlight_color": "#39F5AC", "font_size": 64, "position": "lower"},
        "hook_text": "Wait for it {really}",
        "cta_text": "Follow for more",
        "normalize_audio": True,
        "safe_zone": {"top": 0.10, "bottom": 0.20},
    }
    body.update(over)
    return client.post("/render", json=body)


@pytest.mark.parametrize("mode,preset", [("blur", "bold"), ("center", "karaoke"), ("manual", "podcast"), ("face", "gaming")])
def test_render_modes(client, media_root, mode, preset):
    out_key = f"org/x/renders/{mode}/r.mp4"
    thumb_key = f"org/x/renders/{mode}/r.jpg"
    r = _render(client, output_key=out_key, thumbnail_key=thumb_key,
                crop={"mode": mode, "x_center": 0.3, "zoom": 1.2},
                style={"preset": preset, "position": "middle" if preset == "podcast" else "lower"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["ok"] is True and j["output_key"] == out_key and j["thumbnail_key"] == thumb_key
    assert j["width"] == 1080 and j["height"] == 1920
    assert abs(j["duration"] - 3.0) <= 0.15
    assert len(j["sha256"]) == 64 and j["size_bytes"] > 0 and j["ffmpeg_seconds"] >= 0
    if mode == "face":
        assert j["crop_mode_used"] in ("face", "center")
    else:
        assert j["crop_mode_used"] == mode
    info = _probe_file(media_root / out_key)
    v = [s for s in info["streams"] if s["codec_type"] == "video"][0]
    assert (v["width"], v["height"]) == (1080, 1920)
    assert any(s["codec_type"] == "audio" for s in info["streams"])
    assert abs(float(info["format"]["duration"]) - 3.0) <= 0.15
    thumb = media_root / thumb_key
    assert thumb.exists() and thumb.stat().st_size > 0
    t = _probe_file(thumb)["streams"][0]
    assert (t["width"], t["height"]) == (1080, 1920)


def test_render_face_falls_back_without_cascade(client, monkeypatch):
    monkeypatch.setenv("FACE_CASCADE_PATH", "/nonexistent/cascade.xml")
    r = _render(client, output_key="org/x/renders/face2.mp4", thumbnail_key="org/x/renders/face2.jpg",
                crop={"mode": "face"}, captions=[], hook_text=None, cta_text=None)
    assert r.status_code == 200, r.text
    assert r.json()["crop_mode_used"] == "center"


@pytest.mark.parametrize("start,end", [(5.0, 5.0), (6.0, 4.0), (-1.0, 3.0), (2.0, 30.0)])
def test_render_invalid_range(client, start, end):
    r = _render(client, start=start, end=end)
    assert r.status_code == 422 and r.json()["error"] == "invalid_range"


def test_render_invalid_keys(client):
    assert _render(client, output_key="../x.mp4").status_code == 400
    assert _render(client, source_key="org/missing.mp4").status_code == 404


def test_render_noaudio(client, media_root):
    r = _render(client, source_key="org/x/sources/noaudio.mp4", output_key="org/x/renders/na.mp4",
                thumbnail_key="org/x/renders/na.jpg", start=1.0, end=4.0, width=720, height=1280)
    assert r.status_code == 200, r.text
    j = r.json()
    assert (j["width"], j["height"]) == (720, 1280) and abs(j["duration"] - 3.0) <= 0.15
    info = _probe_file(media_root / "org/x/renders/na.mp4")
    assert not any(s["codec_type"] == "audio" for s in info["streams"])


def test_render_default_thumbnail_key(client, media_root):
    r = _render(client, output_key="org/x/renders/auto/clip.mp4", thumbnail_key=None, captions=[],
                hook_text=None, cta_text=None, normalize_audio=False)
    assert r.status_code == 200, r.text
    assert r.json()["thumbnail_key"] == "org/x/renders/auto/clip.jpg"
    assert (media_root / "org/x/renders/auto/clip.jpg").exists()


# ---------------------------------------------------------------- captions (unit)

def test_ass_escaping_and_rebase():
    cues = cap.rebase_cues([
        cap.Cue(1.0, 2.8, "This changed everything!", ["everything"]),
        cap.Cue(2.8, 4.0, SPECIAL),
        cap.Cue(4.0, 9.0, "tail"),
        cap.Cue(20.0, 21.0, "gone"),
    ], 2.0, 5.0)
    assert [(round(c.start, 2), round(c.end, 2)) for c in cues] == [(0.0, 0.8), (0.8, 2.0), (2.0, 3.0)]
    doc = cap.build_ass(cues, cap.CaptionStyle(preset="minimal"), 1080, 1920, 3.0, 0.1, 0.2)
    events = [ln for ln in doc.splitlines() if ln.startswith("Dialogue:")]
    assert len(events) == 3
    # every literal brace is escaped; no override block can be opened by user text
    text = events[1].split("Caption,,0,0,0,,", 1)[1]
    assert "\\{50%\\}" in text and "\\{\\​b1\\}" in text
    assert "\\​N" in text and "\\N" not in text.replace("\\​N", "")
    # emphasis coloured with highlight (#39F5AC -> &HAC F5 39 BGR)
    assert "{\\c&HACF539&}everything!{\\c&HFAF7F4&}" in events[0]
    # safe-zone: bottom margin >= 20% of 1920
    style = [ln for ln in doc.splitlines() if ln.startswith("Style: Caption,")][0]
    assert int(style.split(",")[-2]) >= 384


def test_ass_karaoke_and_hook():
    cues = [cap.Cue(0.0, 2.0, "one two three four")]
    doc = cap.build_ass(cues, cap.CaptionStyle(preset="karaoke"), 1080, 1920, 10.0, 0.1, 0.2,
                        hook_text="Hook {x}", cta_text="CTA")
    assert doc.count("\\kf") == 4
    assert "Hook \\{x\\}" in doc
    assert "0:00:07.00,0:00:10.00,CTA" in doc


# ---------------------------------------------------------------- inspect

def test_inspect_render_ok(client):
    r = _render(client, output_key="org/x/renders/insp.mp4", thumbnail_key="org/x/renders/insp.jpg",
                start=1.0, end=7.0)
    assert r.status_code == 200, r.text
    r = client.post("/inspect", json={
        "key": "org/x/renders/insp.mp4",
        "expected": {"width": 1080, "height": 1920, "min_duration": 5, "max_duration": 180},
        "captions": [{"start": 0.0, "end": 2.0, "text": "hi"}],
    })
    assert r.status_code == 200, r.text
    j = r.json()
    assert (j["width"], j["height"]) == (1080, 1920) and abs(j["duration"] - 6.0) <= 0.15
    assert j["has_audio"] is True and j["audio"]["clipping"] is False
    assert j["integrity_ok"] is True and j["decode_errors"] == []
    assert j["subtitles_within_duration"] is True
    assert len(j["average_hash"]) == 16 and int(j["average_hash"], 16) >= 0
    assert j["checks"] == {"resolution": True, "duration": True, "audio_clipping": True,
                           "black_frames": True, "integrity": True, "subtitle_timing": True}


def test_inspect_failing_checks(client):
    r = client.post("/inspect", json={
        "key": "org/x/sources/a.mp4",
        "expected": {"width": 1080, "height": 1920, "min_duration": 15, "max_duration": 180},
        "captions": [{"start": 10.0, "end": 14.0, "text": "too late"}],
    })
    j = r.json()
    assert j["checks"]["resolution"] is False and j["checks"]["duration"] is False
    assert j["subtitles_within_duration"] is False and j["checks"]["subtitle_timing"] is False


def test_inspect_black_frames(client):
    j = client.post("/inspect", json={"key": "org/x/sources/black.mp4"}).json()
    assert j["black_frames"] and j["black_frames"][0]["start"] < 0.1
    assert abs(j["black_frames"][0]["duration"] - 2.0) < 0.2
    assert j["black_ratio"] > 0.10 and j["checks"]["black_frames"] is False


def test_inspect_clipping(client):
    j = client.post("/inspect", json={"key": "org/x/sources/loud.mp4"}).json()
    assert j["audio"]["max_db"] is not None and j["audio"]["max_db"] >= -0.1
    assert j["audio"]["clipping"] is True and j["checks"]["audio_clipping"] is False


def test_inspect_noaudio(client):
    j = client.post("/inspect", json={"key": "org/x/sources/noaudio.mp4"}).json()
    assert j["has_audio"] is False and j["audio"]["clipping"] is False and j["checks"]["audio_clipping"] is True


def test_inspect_truncated(client, media_root):
    r = _render(client, output_key="org/x/renders/trunc_src.mp4", thumbnail_key="org/x/renders/trunc_src.jpg",
                captions=[], hook_text=None, cta_text=None)
    assert r.status_code == 200, r.text
    data = (media_root / "org/x/renders/trunc_src.mp4").read_bytes()
    (media_root / "org/x/renders/trunc.mp4").write_bytes(data[: len(data) // 2])
    r = client.post("/inspect", json={"key": "org/x/renders/trunc.mp4"})
    if r.status_code == 422:  # ffprobe refused the file entirely: also an integrity failure
        assert r.json()["error"] == "invalid_video"
        return
    j = r.json()
    assert j["integrity_ok"] is False and j["decode_errors"] and j["checks"]["integrity"] is False


def test_inspect_missing_and_invalid(client):
    assert client.post("/inspect", json={"key": "org/none.mp4"}).status_code == 404
    assert client.post("/inspect", json={"key": "/abs.mp4"}).status_code == 400
    assert client.post("/inspect", json={"key": "org/x/sources/garbage.mp4"}).status_code == 422


# ---------------------------------------------------------------- transcribe

def test_transcribe_unavailable(client):
    from app import transcribe as tr

    if tr.faster_whisper_installed():
        pytest.skip("faster-whisper installed; 501 path not applicable")
    r = client.post("/transcribe", json={"key": "org/x/sources/a.mp4", "model": "base"})
    assert r.status_code == 501
    j = r.json()
    assert j["error"] == "transcription_unavailable" and j["detail"]
    assert client.post("/transcribe", json={"key": "org/x/sources/missing.mp4"}).status_code == 404
