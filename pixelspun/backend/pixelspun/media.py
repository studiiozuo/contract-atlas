"""FFmpeg / ffprobe helpers."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path


class FFmpegError(RuntimeError):
    pass


def run(args: list[str], timeout: int = 3600) -> str:
    p = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
    if p.returncode != 0:
        raise FFmpegError(f"{' '.join(args[:6])}... exited {p.returncode}: {p.stderr[-3000:]}")
    return p.stderr + p.stdout


def ffmpeg(*args: str, timeout: int = 3600) -> str:
    return run(["ffmpeg", "-hide_banner", "-y", "-loglevel", "error", *args], timeout)


def probe(path: Path | str) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)],
                         capture_output=True, text=True)
    if out.returncode != 0:
        raise FFmpegError(out.stderr)
    return json.loads(out.stdout)


def duration(path: Path | str) -> float:
    return float(probe(path)["format"]["duration"])


def count_frames(path: Path | str) -> int:
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries",
                          "stream=nb_read_packets", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return int(out.stdout.strip() or 0)
