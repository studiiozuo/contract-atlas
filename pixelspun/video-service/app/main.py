"""FastAPI entrypoint for the pixelspun video service. See CONTRACT.md."""

from __future__ import annotations

import hmac
import importlib.util
import logging
import os
from typing import Literal, Optional

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import __version__
from . import captions as cap
from . import face
from . import ffmpeg as ff
from . import transcribe as tr
from .ffmpeg import MediaError

log = logging.getLogger("video-service")

app = FastAPI(title="pixelspun video-service", version=__version__)


# ---------------------------------------------------------------- errors

def _err(status: int, code: str, detail: Optional[str] = None) -> JSONResponse:
    body = {"error": code}
    if detail:
        body["detail"] = detail
    return JSONResponse(status_code=status, content=body)


@app.exception_handler(MediaError)
async def _media_error(_: Request, exc: MediaError):
    return _err(exc.status, exc.code, exc.detail or None)


@app.exception_handler(RequestValidationError)
async def _validation_error(_: Request, exc: RequestValidationError):
    parts = []
    for e in exc.errors()[:10]:
        loc = ".".join(str(x) for x in e.get("loc", ()) if x != "body")
        parts.append(f"{loc}: {e.get('msg')}")
    return _err(422, "invalid_request", "; ".join(parts) or "invalid request body")


_HTTP_CODES = {404: "not_found", 405: "method_not_allowed", 401: "unauthorized"}


@app.exception_handler(StarletteHTTPException)
async def _http_error(_: Request, exc: StarletteHTTPException):
    return _err(exc.status_code, _HTTP_CODES.get(exc.status_code, "http_error"), str(exc.detail) if exc.detail else None)


@app.exception_handler(Exception)
async def _unhandled(_: Request, exc: Exception):  # pragma: no cover - defensive
    log.exception("unhandled error")
    return _err(500, "internal_error", f"{type(exc).__name__}: {exc}"[:2000])


# ---------------------------------------------------------------- auth

@app.middleware("http")
async def _auth(request: Request, call_next):
    token = os.environ.get("VIDEO_SERVICE_TOKEN")
    if token and not (request.method == "GET" and request.url.path == "/health"):
        given = request.headers.get("x-video-token", "")
        if not hmac.compare_digest(given.encode("utf-8"), token.encode("utf-8")):
            return _err(401, "unauthorized")
    return await call_next(request)


# ---------------------------------------------------------------- keys

def media_root() -> str:
    root = os.path.realpath(os.path.abspath(os.environ.get("MEDIA_ROOT", "./.media")))
    os.makedirs(root, exist_ok=True)
    return root


def resolve_key(key: str) -> str:
    """Map a key to an absolute path under MEDIA_ROOT, or raise 400 invalid_key."""
    if not isinstance(key, str) or not key.strip() or "\x00" in key:
        raise MediaError(400, "invalid_key", "empty key")
    if key.startswith("/") or key.startswith("\\") or ".." in key or "\\" in key or (len(key) > 1 and key[1] == ":"):
        raise MediaError(400, "invalid_key", "key must be a relative POSIX path without '..'")
    root = media_root()
    path = os.path.realpath(os.path.join(root, key))
    if path == root or os.path.commonpath([root, path]) != root:
        raise MediaError(400, "invalid_key", "key resolves outside MEDIA_ROOT")
    return path


def input_path(key: str) -> str:
    p = resolve_key(key)
    if not os.path.isfile(p):
        raise MediaError(404, "not_found", f"no such file: {key}")
    return p


def output_path(key: str) -> str:
    p = resolve_key(key)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    if os.path.isdir(p):
        raise MediaError(400, "invalid_key", "output key is a directory")
    return p


# ---------------------------------------------------------------- models

class KeyBody(BaseModel):
    key: str


class TranscribeBody(BaseModel):
    key: str
    model: Literal["tiny", "base", "small", "medium", "large-v3"] = "base"
    language: Optional[str] = None


class AnalyzeBody(BaseModel):
    key: str
    scene_threshold: float = Field(0.35, gt=0, lt=1)
    silence_db: float = Field(-35, lt=0, ge=-120)
    silence_min: float = Field(0.6, gt=0, le=60)


class CropSpec(BaseModel):
    mode: Literal["blur", "center", "face", "manual"] = "blur"
    x_center: float = 0.5
    zoom: float = 1.0


class CaptionIn(BaseModel):
    start: float
    end: float
    text: str
    emphasis: list[str] = Field(default_factory=list)


class StyleSpec(BaseModel):
    preset: Literal["bold", "karaoke", "minimal", "podcast", "gaming"] = "bold"
    font: str = "Inter"
    primary_color: str = cap.DEFAULT_PRIMARY
    highlight_color: str = cap.DEFAULT_HIGHLIGHT
    font_size: int = Field(64, ge=8, le=400)
    position: Literal["lower", "middle"] = "lower"


class SafeZone(BaseModel):
    top: float = Field(0.10, ge=0, le=0.45)
    bottom: float = Field(0.20, ge=0, le=0.45)


class RenderBody(BaseModel):
    source_key: str
    output_key: str
    thumbnail_key: Optional[str] = None
    start: float
    end: float
    width: int = Field(1080, ge=16, le=4096, multiple_of=2)
    height: int = Field(1920, ge=16, le=4096, multiple_of=2)
    crop: CropSpec = Field(default_factory=CropSpec)
    captions: list[CaptionIn] = Field(default_factory=list)
    style: StyleSpec = Field(default_factory=StyleSpec)
    hook_text: Optional[str] = None
    cta_text: Optional[str] = None
    normalize_audio: bool = True
    safe_zone: SafeZone = Field(default_factory=SafeZone)


class Expected(BaseModel):
    width: Optional[int] = None
    height: Optional[int] = None
    min_duration: Optional[float] = None
    max_duration: Optional[float] = None


class InspectCaption(BaseModel):
    start: float
    end: float
    text: str = ""


class InspectBody(BaseModel):
    key: str
    expected: Expected = Field(default_factory=Expected)
    captions: list[InspectCaption] = Field(default_factory=list)


# ---------------------------------------------------------------- routes

def _scenedetect_available() -> bool:
    return importlib.util.find_spec("scenedetect") is not None


@app.get("/health")
def health():
    return {
        "ok": True,
        "version": __version__,
        "ffmpeg": ff.ffmpeg_version(),
        "ffprobe": ff.ffprobe_available(),
        "faster_whisper": tr.faster_whisper_installed(),
        "opencv": face.opencv_available(),
        "scenedetect": _scenedetect_available(),
        "face_detection": face.face_detection_available(),
        "media_root": media_root(),
    }


@app.post("/probe")
def probe(body: KeyBody):
    return ff.probe(input_path(body.key)).as_dict()


@app.post("/transcribe")
def transcribe(body: TranscribeBody):
    path = input_path(body.key)
    try:
        return tr.transcribe(path, body.model, body.language)
    except tr.TranscriptionUnavailable as exc:
        raise MediaError(501, "transcription_unavailable", str(exc)[:2000]) from exc
    except RuntimeError as exc:
        raise MediaError(500, "transcription_failed", str(exc)[:2000]) from exc


@app.post("/analyze")
def analyze(body: AnalyzeBody):
    path = input_path(body.key)
    info = ff.probe(path)
    engine = "ffmpeg"
    scenes = None
    if _scenedetect_available():
        try:
            scenes = ff.scenes_pyscenedetect(path, body.scene_threshold)
            engine = "pyscenedetect"
        except Exception:  # pragma: no cover - optional dependency
            log.warning("PySceneDetect failed; falling back to ffmpeg", exc_info=True)
            scenes = None
    if scenes is None:
        scenes = ff.scenes_ffmpeg(path, body.scene_threshold)
    if info.has_audio:
        silences, loudness = ff.audio_stats(path, info.duration, body.silence_db, body.silence_min)
    else:
        silences, loudness = [], {"mean_db": None, "max_db": None}
    return {"scenes": scenes, "silences": silences, "loudness": loudness, "scene_engine": engine}


@app.post("/render")
def render(body: RenderBody):
    src = input_path(body.source_key)
    out = output_path(body.output_key)
    thumb_key = body.thumbnail_key or (os.path.splitext(body.output_key)[0] + ".jpg")
    thumb = output_path(thumb_key)
    if thumb == out:
        raise MediaError(400, "invalid_key", "thumbnail_key must differ from output_key")
    info = ff.probe(src)
    if body.start < 0 or body.end <= body.start or body.end > info.duration + 0.05:
        raise MediaError(
            422, "invalid_range",
            f"need 0 <= start < end <= duration ({info.duration:.3f}); got start={body.start}, end={body.end}",
        )
    end = min(body.end, info.duration)
    duration = end - body.start
    if duration <= 0.01:
        raise MediaError(422, "invalid_range", "clip too short")

    mode = body.crop.mode
    x_center = min(max(body.crop.x_center, 0.0), 1.0)
    zoom = min(max(body.crop.zoom, 1.0), 5.0)
    mode_used = mode
    if mode == "face":
        fx = face.detect_x_center(src, body.start, end)
        if fx is None:
            mode_used = "center"
        else:
            x_center = fx
        render_mode = "center"
    elif mode == "center":
        render_mode, zoom = "center", 1.0
    else:
        render_mode = mode

    cues = cap.rebase_cues(
        [cap.Cue(c.start, c.end, c.text, c.emphasis) for c in body.captions], body.start, end
    )
    ass = None
    if cues or (body.hook_text or "").strip() or (body.cta_text or "").strip():
        s = body.style
        ass = cap.build_ass(
            cues,
            cap.CaptionStyle(s.preset, s.font, s.primary_color, s.highlight_color, s.font_size, s.position),
            body.width, body.height, duration,
            safe_top=body.safe_zone.top, safe_bottom=body.safe_zone.bottom,
            hook_text=body.hook_text, cta_text=body.cta_text,
        )

    elapsed = ff.render(
        src, out, body.start, end, info, body.width, body.height,
        render_mode, x_center, zoom, ass, body.normalize_audio,
    )
    try:
        out_info = ff.probe(out)
    except MediaError as exc:
        raise MediaError(500, "render_failed", f"output not readable: {exc.detail}") from exc
    ff.thumbnail(out, thumb, out_info.duration / 3.0, body.width, body.height)
    return {
        "ok": True,
        "output_key": body.output_key,
        "thumbnail_key": thumb_key,
        "duration": out_info.duration,
        "width": out_info.width,
        "height": out_info.height,
        "size_bytes": os.path.getsize(out),
        "crop_mode_used": mode_used,
        "sha256": ff.sha256_file(out),
        "ffmpeg_seconds": round(elapsed, 3),
    }


@app.post("/inspect")
def inspect(body: InspectBody):
    path = input_path(body.key)
    info = ff.probe(path)
    blacks, vol = ff.black_and_volume(path, info.has_audio)
    errors, rc = ff.decode_errors(path)
    integrity_ok = rc == 0 and not errors
    black_total = sum(b["duration"] for b in blacks)
    black_ratio = round(min(1.0, black_total / info.duration), 4) if info.duration > 0 else 0.0
    clipping = vol["max_db"] is not None and vol["max_db"] >= -0.1
    subs_ok = all(c.start >= -0.05 and c.end <= info.duration + 0.05 and c.end >= c.start for c in body.captions)
    e = body.expected
    res_ok = (e.width is None or e.width == info.width) and (e.height is None or e.height == info.height)
    dur_ok = (e.min_duration is None or info.duration >= e.min_duration) and (
        e.max_duration is None or info.duration <= e.max_duration
    )
    return {
        "width": info.width,
        "height": info.height,
        "duration": info.duration,
        "has_audio": info.has_audio,
        "audio": {"mean_db": vol["mean_db"], "max_db": vol["max_db"], "clipping": clipping},
        "black_frames": blacks,
        "black_ratio": black_ratio,
        "decode_errors": errors,
        "integrity_ok": integrity_ok,
        "average_hash": ff.average_hash(path, info.duration / 2.0),
        "subtitles_within_duration": subs_ok,
        "checks": {
            "resolution": res_ok,
            "duration": dur_ok,
            "audio_clipping": not clipping,
            "black_frames": black_ratio < 0.10,
            "integrity": integrity_ok,
            "subtitle_timing": subs_ok,
        },
    }
