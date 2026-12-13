"""Agent 13 — Post-Production (FFmpeg).

Master timeline is 1920x1080 @ 30 fps. Each delivery format is derived from the master
with a blurred-fill reframe, then logo, call-to-action card and subtitles are applied per
format so they sit correctly in each frame.
"""
from __future__ import annotations

import json
import re
import subprocess
import tempfile
from pathlib import Path

from ..config import get_settings

FPS = 30
MASTER = (1920, 1080)
FORMATS = {"16:9": (1920, 1080), "9:16": (1080, 1920), "1:1": (1080, 1080), "4:5": (1080, 1350)}
TARGET_LUFS = -14.0  # common loudness target for social/streaming platforms
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
VIDEO_ENC = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "20", "-r", str(FPS)]


class FFmpegError(RuntimeError):
    pass


def _run(args: list[str], cwd: str | Path | None = None) -> str:
    s = get_settings()
    cmd = [s.ffmpeg_bin, "-hide_banner", "-y", "-loglevel", "error", *args]
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=1800)
    if p.returncode != 0:
        raise FFmpegError(p.stderr.strip()[-1500:] or "ffmpeg failed")
    return p.stderr


def probe(path: str | Path) -> dict:
    s = get_settings()
    p = subprocess.run([s.ffprobe_bin, "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)],
                       capture_output=True, text=True, timeout=120)
    if p.returncode != 0:
        raise FFmpegError(p.stderr.strip()[-500:])
    data = json.loads(p.stdout)
    v = next((st for st in data["streams"] if st["codec_type"] == "video"), None)
    a = next((st for st in data["streams"] if st["codec_type"] == "audio"), None)
    return {"duration": float(data["format"].get("duration", 0)),
            "width": int(v["width"]) if v else None, "height": int(v["height"]) if v else None,
            "has_audio": a is not None, "has_video": v is not None}


def is_image(path: str | Path) -> bool:
    return Path(path).suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}


def normalize_clip(src: str | Path, dest: str | Path, seconds: float, size=MASTER) -> Path:
    """Scale/pad any scene (video or still) to the master size, exact duration, no audio."""
    w, h = size
    vf = (f"scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,"
          f"setsar=1,fps={FPS}")
    if is_image(src):
        # Gentle push-in so stills read as motion.
        vf = (f"scale={w * 2}:{h * 2}:force_original_aspect_ratio=decrease,pad={w * 2}:{h * 2}:(ow-iw)/2:(oh-ih)/2,"
              f"zoompan=z='min(zoom+0.0008,1.08)':d={int(seconds * FPS)}:s={w}x{h}:fps={FPS},setsar=1")
        _run(["-loop", "1", "-i", str(src), "-t", f"{seconds:.3f}", "-vf", vf, "-an", *VIDEO_ENC, str(dest)])
    else:
        # tpad clones the last frame if a generated clip is shorter than its slot.
        _run(["-i", str(src), "-vf", vf + f",tpad=stop_mode=clone:stop_duration={seconds:.3f}",
              "-t", f"{seconds:.3f}", "-an", *VIDEO_ENC, str(dest)])
    return Path(dest)


def concat(clips: list[Path], dest: Path) -> Path:
    lst = dest.with_suffix(".txt")
    lst.write_text("".join(f"file '{c.resolve()}'\n" for c in clips))
    _run(["-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(dest)])
    return dest


def mix_audio(video: Path, dest: Path, duration: float, voiceover: Path | None = None,
              music: Path | None = None, music_gain: float = 0.35) -> Path:
    """Music bed ducked under voiceover, faded out, whole mix normalised to TARGET_LUFS."""
    inputs = ["-i", str(video)]
    chains = []
    idx = 1
    vo_label = mus_label = None
    if voiceover:
        inputs += ["-i", str(voiceover)]
        chains.append(f"[{idx}:a]aresample=48000,apad,atrim=0:{duration:.3f}[vo]")
        vo_label = "vo"
        idx += 1
    if music:
        inputs += ["-stream_loop", "-1", "-i", str(music)]
        fade_start = max(0.0, duration - 1.5)
        chains.append(f"[{idx}:a]aresample=48000,atrim=0:{duration:.3f},volume={music_gain},"
                      f"afade=t=out:st={fade_start:.3f}:d=1.5[mus]")
        mus_label = "mus"
        idx += 1
    if vo_label and mus_label:
        chains.append("[vo]asplit=2[vo1][vo2]")
        chains.append("[mus][vo1]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=350[duck]")
        chains.append("[duck][vo2]amix=inputs=2:duration=first:normalize=0[mix]")
        mix = "mix"
    elif vo_label or mus_label:
        mix = vo_label or mus_label
    else:  # silent track so every deliverable has audio
        inputs += ["-f", "lavfi", "-t", f"{duration:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
        chains.append(f"[{idx}:a]anull[sil]")
        mix = "sil"
    chains.append(f"[{mix}]loudnorm=I={TARGET_LUFS}:TP=-1.5:LRA=11,aresample=48000,"
                  f"apad,atrim=0:{duration:.3f}[aout]")
    _run([*inputs, "-filter_complex", ";".join(chains), "-map", "0:v", "-map", "[aout]",
          "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", f"{duration:.3f}", str(dest)])
    return dest


def _ts(t: float) -> str:
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _wrap(text: str, width: int = 38) -> str:
    words, lines, cur = text.split(), [], ""
    for w in words:
        if len(cur) + len(w) + 1 > width and cur:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    if cur:
        lines.append(cur)
    return "\n".join(lines)


def make_srt(cues: list[dict]) -> str:
    """cues: [{start, end, text}] in seconds. Long cues are split so each card stays readable."""
    out, n = [], 1
    for c in cues:
        text = (c.get("text") or "").strip()
        if not text:
            continue
        words = text.split()
        chunks = [" ".join(words[i:i + 12]) for i in range(0, len(words), 12)] or [text]
        span = (c["end"] - c["start"]) / len(chunks)
        for i, ch in enumerate(chunks):
            st, en = c["start"] + i * span, c["start"] + (i + 1) * span
            out.append(f"{n}\n{_ts(st)} --> {_ts(en)}\n{_wrap(ch)}\n")
            n += 1
    return "\n".join(out)


def render_format(master: Path, dest: Path, fmt: str, duration: float, *, srt_text: str | None = None,
                  logo: Path | None = None, cta: str | None = None, cta_seconds: float = 3.0) -> Path:
    w, h = FORMATS[fmt]
    work = Path(tempfile.mkdtemp(prefix="fmt-"))
    inputs = ["-i", str(master.resolve())]
    if (w, h) == MASTER:
        chain = "[0:v]setsar=1[base]"
    else:
        chain = (f"[0:v]split=2[a][b];[a]scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},"
                 f"boxblur=24:2[bg];[b]scale={w}:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[base]")
    cur = "base"
    if logo:
        inputs += ["-i", str(logo.resolve())]
        lw = int(min(w, h) * 0.16)
        chain += f";[1:v]scale={lw}:-1[lg];[{cur}][lg]overlay=W-w-{int(w * 0.04)}:{int(h * 0.04)}[wl]"
        cur = "wl"
    if cta:
        (work / "cta.txt").write_text(cta)
        size = int(min(w, h) * 0.06)
        chain += (f";[{cur}]drawtext=fontfile={FONT}:textfile=cta.txt:fontsize={size}:fontcolor=white:"
                  f"box=1:boxcolor=black@0.55:boxborderw={size // 2}:x=(w-text_w)/2:y=h*0.72:"
                  f"enable='gte(t,{max(0.0, duration - cta_seconds):.3f})'[wc]")
        cur = "wc"
    if srt_text:
        (work / "subs.srt").write_text(srt_text)
        fs = 16 if w >= h else 11
        chain += (f";[{cur}]subtitles=subs.srt:force_style='FontName=DejaVu Sans,FontSize={fs},"
                  f"Outline=2,Shadow=0,MarginV={40 if w >= h else 120}'[ws]")
        cur = "ws"
    _run([*inputs, "-filter_complex", chain, "-map", f"[{cur}]", "-map", "0:a?", *VIDEO_ENC,
          "-c:a", "aac", "-b:a", "192k", "-t", f"{duration:.3f}", "-movflags", "+faststart",
          str(dest.resolve())], cwd=work)
    return dest


def measure_lufs(path: str | Path) -> float | None:
    s = get_settings()
    p = subprocess.run([s.ffmpeg_bin, "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=framelog=quiet",
                        "-f", "null", "-"], capture_output=True, text=True, timeout=600)
    m = re.findall(r"I:\s+(-?\d+(?:\.\d+)?) LUFS", p.stderr)
    return float(m[-1]) if m else None


def watermark_image(src: str | Path, dest: str | Path, text: str) -> Path:
    """Diagonal-free, legible preview watermark for speculative concept art."""
    work = Path(tempfile.mkdtemp(prefix="wm-"))
    (work / "wm.txt").write_text(text)
    vf = (f"drawtext=fontfile={FONT}:textfile=wm.txt:fontsize=h/14:fontcolor=white@0.45:"
          f"x=(w-text_w)/2:y=(h-text_h)/2:box=1:boxcolor=black@0.25:boxborderw=20,"
          f"drawtext=fontfile={FONT}:textfile=wm.txt:fontsize=h/32:fontcolor=white@0.6:x=w-text_w-20:y=h-text_h-20")
    _run(["-i", str(Path(src).resolve()), "-vf", vf, "-frames:v", "1", str(Path(dest).resolve())], cwd=work)
    return Path(dest)


def assemble(scenes: list[dict], out_dir: Path, *, formats: list[str], cues: list[dict] | None,
             voiceover: Path | None, music: Path | None, logo: Path | None, cta: str | None) -> dict:
    """scenes: [{path, seconds}] in order. Returns {master, outputs:{fmt: path}, duration}."""
    out_dir.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="asm-"))
    clips = [normalize_clip(sc["path"], work / f"scene{i:02d}.mp4", float(sc["seconds"])) for i, sc in enumerate(scenes)]
    duration = sum(float(sc["seconds"]) for sc in scenes)
    silent = concat(clips, work / "silent.mp4")
    master = mix_audio(silent, out_dir / "master.mp4", duration, voiceover=voiceover, music=music)
    srt = make_srt(cues) if cues else None
    if srt:
        (out_dir / "subtitles.srt").write_text(srt)
    outputs = {}
    for fmt in formats:
        name = f"final_{fmt.replace(':', 'x')}.mp4"
        outputs[fmt] = str(render_format(master, out_dir / name, fmt, duration, srt_text=srt, logo=logo, cta=cta))
    return {"master": str(master), "outputs": outputs, "duration": duration,
            "subtitles": str(out_dir / "subtitles.srt") if srt else None}
