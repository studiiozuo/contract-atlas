"""Generate a synthetic hip-hop TEST SIGNAL (drums, 808 bass, pads) with section structure.

It exists only to exercise the pipeline end-to-end. It is not music for release and is never
used in place of an uploaded Suno song.

usage: python make_test_song.py out.mp3 [bars=16] [bpm=96]
"""
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100


def env(n, a=0.002, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(t / a, 1) * np.exp(-t / d)


def kick(n):
    t = np.arange(n) / SR
    f = 50 + 90 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.001, 0.25)


def snare(n, rng):
    return (rng.standard_normal(n) * 0.6 + np.sin(2 * np.pi * 190 * np.arange(n) / SR) * 0.4) * env(n, 0.001, 0.09)


def hat(n, rng):
    x = rng.standard_normal(n)
    x = np.diff(x, prepend=0)
    return x * env(n, 0.0005, 0.025) * 0.3


def make(path: Path, bars: int = 16, bpm: float = 96.0):
    rng = np.random.default_rng(7)
    beat = 60 / bpm
    total = int(bars * 4 * beat * SR) + SR
    mix = np.zeros(total)
    # structure (bars): intro 2, verse 4, chorus 4, verse 2, chorus 4  → repeats chorus for section detection
    plan = (["intro"] * 2 + ["verse"] * 4 + ["chorus"] * 4 + ["verse"] * 2 + ["chorus"] * 4 + ["outro"] * 16)[:bars]
    roots = [55.0, 55.0, 43.65, 49.0]  # A, A, F, G
    for b, sec in enumerate(plan):
        for q in range(4):
            i0 = int((b * 4 + q) * beat * SR)
            n = int(beat * SR)
            root = roots[b % 4]
            if sec != "intro":
                if q in (0, 2) or (sec == "chorus" and q == 3):
                    mix[i0:i0 + n] += kick(n) * (1.0 if sec == "chorus" else 0.85)
                if q in (1, 3):
                    mix[i0:i0 + n] += snare(n, rng) * 0.5
                t = np.arange(n) / SR
                mix[i0:i0 + n] += np.sin(2 * np.pi * root * t) * env(n, 0.005, beat * 0.9) * (0.55 if sec == "chorus" else 0.4)
            for e in range(2):
                j = i0 + int(e * beat / 2 * SR)
                mix[j:j + n // 2] += hat(n // 2, rng)
            # pad / lead
            t = np.arange(n) / SR
            chord = sum(np.sin(2 * np.pi * root * 4 * r * t) for r in (1, 1.189, 1.498)) / 3
            amp = 0.10 if sec in ("intro", "verse") else 0.2
            mix[i0:i0 + n] += chord * amp
            if sec == "chorus":
                mix[i0:i0 + n] += np.sign(np.sin(2 * np.pi * root * 8 * t)) * 0.04 * env(n, 0.01, beat)
    mix /= np.abs(mix).max() * 1.1
    with tempfile.TemporaryDirectory() as d:
        wav = Path(d) / "t.wav"
        sf.write(wav, np.stack([mix, mix], 1), SR)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-metadata", "title=Pipeline Test Signal",
                        "-metadata", "artist=PixelSpun Test", "-b:a", "256k", str(path)], check=True)


if __name__ == "__main__":
    make(Path(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 16, float(sys.argv[3]) if len(sys.argv) > 3 else 96.0)
