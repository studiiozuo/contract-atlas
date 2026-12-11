"""FFmpeg / FFprobe helpers. Every invocation uses an argv list (never a shell) and a timeout."""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
import time
from dataclasses import dataclass
from typing import Any, Optional, Sequence

FFMPEG = os.environ.get("FFMPEG_BIN", "ffmpeg")
FFPROBE = os.environ.get("FFPROBE_BIN", "ffprobe")


class MediaError(Exception):
    """Raised with an HTTP status, error code and detail; translated by the API layer."""

    def __init__(self, status: int, code: str, detail: str = ""):
        super().__init__(f"{code}: {detail}")
        self.status = status
        self.code = code
        self.detail = detail


def ffmpeg_timeout() -> float:
    try:
        return float(os.environ.get("FFMPEG_TIMEOUT_SECONDS", "900"))
    except ValueError:
        return 900.0


def render_preset() -> str:
    p = os.environ.get("RENDER_PRESET", "veryfast")
    allowed = {"ultrafast", "superfast", "veryfast", "faster", "fast", "medium", "slow", "slower", "veryslow"}
    return p if p in allowed else "veryfast"


def run(argv: Sequence[str], timeout: Optional[float] = None, capture_stdout: bool = False) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(
            list(argv),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE if capture_stdout else subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            timeout=timeout if timeout is not None else ffmpeg_timeout(),
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise MediaError(504, "timeout", f"{argv[0]} exceeded {exc.timeout}s") from exc
    except FileNotFoundError as exc:
        raise MediaError(500, "ffmpeg_missing", f"{argv[0]} not found") from exc


def _stderr(proc: subprocess.CompletedProcess) -> str:
    return (proc.stderr or b"").decode("utf-8", "replace")


# ---------------------------------------------------------------- versions / capabilities

def ffmpeg_version() -> Optional[str]:
    if not shutil.which(FFMPEG):
        return None
    try:
        proc = subprocess.run([FFMPEG, "-version"], capture_output=True, timeout=10)
    except Exception:
        return None
    m = re.search(r"ffmpeg version n?(\d+(?:\.\d+)+)", proc.stdout.decode("utf-8", "replace"))
    return m.group(1) if m else None


def ffprobe_available() -> bool:
    return shutil.which(FFPROBE) is not None


# ---------------------------------------------------------------- probe

@dataclass
class ProbeResult:
    duration: float
    width: int
    height: int
    fps: float
    video_codec: str
    audio_codec: Optional[str]
    has_audio: bool
    size_bytes: int
    format: str

    def as_dict(self) -> dict[str, Any]:
        return dict(self.__dict__)


def _parse_rate(r: Optional[str]) -> float:
    if not r or r in ("0/0", "N/A"):
        return 0.0
    try:
        if "/" in r:
            a, b = r.split("/", 1)
            return float(a) / float(b) if float(b) else 0.0
        return float(r)
    except ValueError:
        return 0.0


def _f(v: Any) -> Optional[float]:
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def probe(path: str) -> ProbeResult:
    proc = run(
        [FFPROBE, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", path],
        capture_stdout=True,
    )
    if proc.returncode != 0:
        raise MediaError(422, "invalid_video", _stderr(proc)[-2000:].strip() or "ffprobe failed")
    try:
        data = json.loads(proc.stdout.decode("utf-8", "replace") or "{}")
    except json.JSONDecodeError as exc:
        raise MediaError(422, "invalid_video", "unparseable ffprobe output") from exc
    streams = data.get("streams") or []
    fmt = data.get("format") or {}
    video = next((s for s in streams if s.get("codec_type") == "video" and not (s.get("disposition") or {}).get("attached_pic")), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if video is None or not video.get("width") or not video.get("height"):
        raise MediaError(422, "invalid_video", "no video stream")
    duration = _f(fmt.get("duration")) or _f(video.get("duration")) or 0.0
    if duration <= 0:
        raise MediaError(422, "invalid_video", "unknown or zero duration")
    fps = _parse_rate(video.get("avg_frame_rate")) or _parse_rate(video.get("r_frame_rate"))
    try:
        size_bytes = int(fmt.get("size") or os.path.getsize(path))
    except (TypeError, ValueError):
        size_bytes = os.path.getsize(path)
    return ProbeResult(
        duration=round(duration, 3),
        width=int(video["width"]),
        height=int(video["height"]),
        fps=round(fps, 3),
        video_codec=str(video.get("codec_name") or "unknown"),
        audio_codec=str(audio.get("codec_name")) if audio else None,
        has_audio=audio is not None,
        size_bytes=size_bytes,
        format=str(fmt.get("format_name") or "unknown"),
    )


# ---------------------------------------------------------------- analyze

_PTS_RE = re.compile(r"pts_time:\s*([0-9.]+)")
_SIL_START_RE = re.compile(r"silence_start:\s*(-?[0-9.]+)")
_SIL_END_RE = re.compile(r"silence_end:\s*(-?[0-9.]+)")
_MEAN_RE = re.compile(r"mean_volume:\s*(-?[0-9.]+|-inf)\s*dB")
_MAX_RE = re.compile(r"max_volume:\s*(-?[0-9.]+|-inf)\s*dB")
_BLACK_RE = re.compile(r"black_start:\s*([0-9.]+)\s+black_end:\s*([0-9.]+)\s+black_duration:\s*([0-9.]+)")


def _db(m: Optional[re.Match]) -> Optional[float]:
    if not m or m.group(1) == "-inf":
        return None
    return _f(m.group(1))


def scenes_ffmpeg(path: str, threshold: float) -> list[float]:
    vf = f"scale=320:-2,select='gt(scene,{threshold:.4f})',showinfo"
    proc = run([FFMPEG, "-hide_banner", "-nostats", "-i", path, "-an", "-sn", "-vf", vf, "-f", "null", "-"])
    if proc.returncode != 0:
        raise MediaError(422, "invalid_video", _stderr(proc)[-2000:])
    out = []
    for line in _stderr(proc).splitlines():
        if "Parsed_showinfo" in line and "pts_time" in line:
            m = _PTS_RE.search(line)
            if m:
                out.append(round(float(m.group(1)), 3))
    return sorted(set(out))


def scenes_pyscenedetect(path: str, threshold: float) -> list[float]:  # pragma: no cover - optional dep
    from scenedetect import ContentDetector, detect  # type: ignore

    scene_list = detect(path, ContentDetector(threshold=max(1.0, threshold * 100.0)))
    return [round(s[0].get_seconds(), 3) for s in scene_list[1:]]


def audio_stats(path: str, duration: float, silence_db: float, silence_min: float) -> tuple[list[dict], dict]:
    af = f"silencedetect=noise={silence_db}dB:d={silence_min},volumedetect"
    proc = run([FFMPEG, "-hide_banner", "-nostats", "-i", path, "-vn", "-sn", "-af", af, "-f", "null", "-"])
    err = _stderr(proc)
    if proc.returncode != 0:
        raise MediaError(422, "invalid_video", err[-2000:])
    silences: list[dict] = []
    cur: Optional[float] = None
    for line in err.splitlines():
        m = _SIL_START_RE.search(line)
        if m:
            cur = max(0.0, float(m.group(1)))
            continue
        m = _SIL_END_RE.search(line)
        if m and cur is not None:
            silences.append({"start": round(cur, 3), "end": round(float(m.group(1)), 3)})
            cur = None
    if cur is not None:
        silences.append({"start": round(cur, 3), "end": round(duration, 3)})
    loud = {"mean_db": _db(_MEAN_RE.search(err)), "max_db": _db(_MAX_RE.search(err))}
    return silences, loud


# ---------------------------------------------------------------- render

def _even(x: float) -> int:
    v = int(math.ceil(x))
    return v + (v % 2)


def filter_escape_path(p: str) -> str:
    """Escape a path for use as a filter option value inside a filtergraph."""
    # level 1: option value inside a filter's argument list
    lvl1 = "".join("\\" + c if c in "\\':" else c for c in p)
    # level 2: filtergraph description
    return "".join("\\" + c if c in "\\'[],;" else c for c in lvl1)


def build_video_filter(src_w: int, src_h: int, out_w: int, out_h: int, mode: str, x_center: float, zoom: float, ass_path: Optional[str]) -> str:
    x_center = min(max(float(x_center), 0.0), 1.0)
    zoom = min(max(float(zoom or 1.0), 1.0), 5.0)
    if mode == "blur":
        bw, bh = max(2, out_w // 4 // 2 * 2), max(2, out_h // 4 // 2 * 2)
        chain = (
            "[0:v]split=2[bgsrc][fgsrc];"
            f"[bgsrc]scale={bw}:{bh}:force_original_aspect_ratio=increase,crop={bw}:{bh},"
            f"boxblur=12:2,scale={out_w}:{out_h},setsar=1[bg];"
            f"[fgsrc]scale={out_w}:{out_h}:force_original_aspect_ratio=decrease,setsar=1[fg];"
            "[bg][fg]overlay=(W-w)/2:(H-h)/2:format=auto"
        )
    else:
        s = max(out_w / src_w, out_h / src_h) * zoom
        sw, sh = max(out_w, _even(src_w * s)), max(out_h, _even(src_h * s))
        x = int(round(min(max(x_center * sw - out_w / 2, 0), sw - out_w)))
        y = int(round((sh - out_h) / 2))
        chain = f"[0:v]scale={sw}:{sh}:flags=bicubic,crop={out_w}:{out_h}:{x}:{y},setsar=1"
    if ass_path:
        chain += f",ass=filename={filter_escape_path(ass_path)}"
    chain += ",format=yuv420p[vout]"
    return chain


def render(
    src: str,
    out_path: str,
    start: float,
    end: float,
    src_info: ProbeResult,
    out_w: int,
    out_h: int,
    crop_mode: str,
    x_center: float,
    zoom: float,
    ass_content: Optional[str],
    normalize_audio: bool,
) -> float:
    """Render to out_path atomically. Returns ffmpeg wall seconds."""
    duration = end - start
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    tmpdir = tempfile.mkdtemp(prefix="pxs-render-")
    tmp_out = os.path.join(os.path.dirname(out_path) or ".", f".{os.path.basename(out_path)}.part.mp4")
    try:
        ass_path = None
        if ass_content:
            ass_path = os.path.join(tmpdir, "captions.ass")
            with open(ass_path, "w", encoding="utf-8") as fh:
                fh.write(ass_content)
        vf = build_video_filter(src_info.width, src_info.height, out_w, out_h, crop_mode, x_center, zoom, ass_path)
        argv = [
            FFMPEG, "-hide_banner", "-nostdin", "-y", "-v", "error",
            "-ss", f"{start:.3f}", "-i", src, "-t", f"{duration:.3f}",
            "-filter_complex", vf, "-map", "[vout]",
        ]
        if src_info.has_audio:
            argv += ["-map", "0:a:0"]
            if normalize_audio:
                argv += ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"]
            argv += ["-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2"]
        else:
            argv += ["-an"]
        argv += [
            "-c:v", "libx264", "-preset", render_preset(), "-crf", "21", "-maxrate", os.environ.get("RENDER_MAXRATE", "6M"), "-bufsize", "12M", "-pix_fmt", "yuv420p",
            "-sn", "-dn", "-map_metadata", "-1", "-movflags", "+faststart", "-f", "mp4", tmp_out,
        ]
        t0 = time.monotonic()
        proc = run(argv)
        elapsed = time.monotonic() - t0
        if proc.returncode != 0 or not os.path.exists(tmp_out) or os.path.getsize(tmp_out) == 0:
            raise MediaError(500, "render_failed", _stderr(proc)[-2000:] or "ffmpeg produced no output")
        os.replace(tmp_out, out_path)
        return elapsed
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)
        if os.path.exists(tmp_out):
            try:
                os.remove(tmp_out)
            except OSError:
                pass


def thumbnail(video: str, out_path: str, at: float, width: int, height: int) -> None:
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    tmp = os.path.join(os.path.dirname(out_path) or ".", f".{os.path.basename(out_path)}.part.jpg")
    proc = run([
        FFMPEG, "-hide_banner", "-nostdin", "-y", "-v", "error", "-ss", f"{max(0.0, at):.3f}", "-i", video,
        "-frames:v", "1", "-vf", f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1", "-q:v", "3", "-f", "image2", tmp,
    ])
    if proc.returncode != 0 or not os.path.exists(tmp):
        if os.path.exists(tmp):
            os.remove(tmp)
        raise MediaError(500, "render_failed", "thumbnail: " + _stderr(proc)[-1900:])
    os.replace(tmp, out_path)


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


# ---------------------------------------------------------------- inspect

def black_and_volume(path: str, has_audio: bool) -> tuple[list[dict], dict]:
    argv = [FFMPEG, "-hide_banner", "-nostats", "-i", path, "-vf", "blackdetect=d=0.1:pix_th=0.10"]
    if has_audio:
        argv += ["-af", "volumedetect"]
    else:
        argv += ["-an"]
    argv += ["-sn", "-f", "null", "-"]
    proc = run(argv)
    err = _stderr(proc)
    blacks = [
        {"start": round(float(a), 3), "end": round(float(b), 3), "duration": round(float(c), 3)}
        for a, b, c in _BLACK_RE.findall(err)
    ]
    vol = {"mean_db": _db(_MEAN_RE.search(err)), "max_db": _db(_MAX_RE.search(err))} if has_audio else {"mean_db": None, "max_db": None}
    return blacks, vol


def decode_errors(path: str) -> tuple[list[str], int]:
    proc = run([FFMPEG, "-hide_banner", "-nostats", "-v", "error", "-i", path, "-f", "null", "-"])
    lines = [ln.strip() for ln in _stderr(proc).splitlines() if ln.strip()]
    return lines[:50], proc.returncode


def average_hash(path: str, at: float) -> Optional[str]:
    proc = run(
        [FFMPEG, "-hide_banner", "-nostdin", "-v", "error", "-ss", f"{max(0.0, at):.3f}", "-i", path,
         "-frames:v", "1", "-vf", "scale=8:8:flags=area,format=gray", "-f", "rawvideo", "-"],
        capture_stdout=True,
    )
    data = proc.stdout or b""
    if len(data) < 64:
        return None
    px = list(data[:64])
    mean = sum(px) / 64.0
    bits = 0
    for p in px:
        bits = (bits << 1) | (1 if p >= mean else 0)
    return f"{bits:016x}"
