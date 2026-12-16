"""Video metadata (ffprobe) and poster/thumbnail extraction (ffmpeg).

Used when the founder uploads finished episodes: the metadata feeds the episode
record (duration, resolution) and thumbnails feed the player and Open Graph.
Runs locally only; nothing is uploaded anywhere.

    python -m zuo_services.video episode.mp4 --thumbs out/ --count 4
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from fractions import Fraction
from pathlib import Path


class ToolMissing(RuntimeError):
    pass


def _tool(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise ToolMissing(f"{name} not found on PATH")
    return path


def probe(src: Path) -> dict:
    out = subprocess.run(
        [_tool("ffprobe"), "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(src)],
        check=True, capture_output=True, text=True, timeout=60,
    ).stdout
    raw = json.loads(out)
    v = next((s for s in raw.get("streams", []) if s.get("codec_type") == "video"), {})
    a = next((s for s in raw.get("streams", []) if s.get("codec_type") == "audio"), None)
    fps = float(Fraction(v["avg_frame_rate"])) if v.get("avg_frame_rate", "0/0") not in ("0/0", "") else 0.0
    return {
        "file": src.name,
        "duration": round(float(raw.get("format", {}).get("duration", 0.0)), 3),
        "bytes": int(raw.get("format", {}).get("size", 0)),
        "width": v.get("width"), "height": v.get("height"),
        "video_codec": v.get("codec_name"), "fps": round(fps, 3),
        "audio_codec": a.get("codec_name") if a else None,
        "has_audio": a is not None,
        "bitrate": int(raw.get("format", {}).get("bit_rate", 0) or 0),
    }


def thumbnails(src: Path, out_dir: Path, count: int = 4, width: int = 1280) -> list[Path]:
    """Evenly spaced JPEG frames (skips the first/last 5%) for posters and scrubbing."""
    meta = probe(src)
    out_dir.mkdir(parents=True, exist_ok=True)
    dur = meta["duration"] or 0.0
    paths = []
    for i in range(count):
        t = dur * (0.05 + 0.9 * (i + 0.5) / count) if dur else 0
        path = out_dir / f"{src.stem}-thumb-{i + 1}.jpg"
        subprocess.run(
            [_tool("ffmpeg"), "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", str(src), "-frames:v", "1",
             "-vf", f"scale='min({width},iw)':-2", "-map_metadata", "-1", "-q:v", "3", str(path)],
            check=True, capture_output=True, timeout=120,
        )
        paths.append(path)
    return paths


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("src", type=Path)
    ap.add_argument("--thumbs", type=Path)
    ap.add_argument("--count", type=int, default=4)
    a = ap.parse_args(argv)
    result = probe(a.src)
    if a.thumbs:
        result["thumbnails"] = [p.name for p in thumbnails(a.src, a.thumbs, a.count)]
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
