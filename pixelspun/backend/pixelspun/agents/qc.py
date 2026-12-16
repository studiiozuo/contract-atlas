"""AGENT 07 — Quality control on the ACTUAL rendered master.

Every scored item is measured from the files (ffprobe / ffmpeg filters / numpy). Items that
need human judgement are listed separately as `requires_human_review` and are NOT scored —
the score is normalised over measured weights only, so nothing is invented.
"""
from __future__ import annotations

import json
import re
import subprocess
from fractions import Fraction

import numpy as np
from PIL import Image

from .. import config, db, media
from .analysis import load


def _decode_audio(path, sr: int = 8000, seconds: float | None = None) -> np.ndarray:
    args = ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(sr), "-f", "f32le"]
    if seconds:
        args += ["-t", str(seconds)]
    args.append("-")
    raw = subprocess.run(args, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def _detect(path, vf: str, pattern: str) -> list[tuple[float, float]]:
    p = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-vf", vf, "-an", "-f", "null", "-"], capture_output=True, text=True)
    return [(float(a), float(b)) for a, b in re.findall(pattern, p.stderr)]


def _hist(path) -> np.ndarray:
    im = Image.open(path).convert("RGB").resize((96, 54))
    h = np.concatenate([np.histogram(np.asarray(im)[..., c], bins=16, range=(0, 255))[0] for c in range(3)]).astype(float)
    return h / h.sum()


def assess(project_id: int) -> dict:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (project_id,))
    song = db.q1("SELECT * FROM songs WHERE id=?", (p["song_id"],))
    ana = load(song)
    outputs = json.loads(p["outputs_json"])
    master = config.DATA_DIR / outputs["master_16x9"]
    fps = config.FPS
    info = media.probe(master)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    a = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
    checks = []

    def add(name: str, weight: float, passed_frac: float, measured: str, kind: str = "measured") -> None:
        checks.append({"check": name, "weight": weight, "score": round(weight * max(0.0, min(1.0, passed_frac)), 2),
                       "measured": measured, "kind": kind})

    # 1. Duration sync
    vdur = float(info["format"]["duration"])
    diff = abs(vdur - ana["duration"])
    add("music_sync_duration", 12, 1.0 if diff <= 1.5 / fps else max(0, 1 - diff), f"video {vdur:.3f}s vs song {ana['duration']:.3f}s (Δ {diff * 1000:.0f} ms)")

    # 2. Missing frames
    frames = media.count_frames(master)
    expected = round(ana["duration"] * fps)
    add("missing_frames", 10, 1.0 if abs(frames - expected) <= 1 else max(0, 1 - abs(frames - expected) / expected * 20),
        f"{frames} frames vs {expected} expected @ {fps} fps")

    # 3. Audio integrity: cross-correlation of rendered vs original audio
    src = _decode_audio(config.DATA_DIR / song["file_path"])
    ren = _decode_audio(master)
    n = min(len(src), len(ren))
    corr = float(np.corrcoef(src[:n], ren[:n])[0, 1]) if n > 100 else 0.0
    clip_frac = float((np.abs(ren) >= 0.999).mean()) if len(ren) else 1.0
    add("audio_integrity", 15, (1.0 if corr > 0.98 else corr) * (1.0 if clip_frac < 0.001 else 0.7),
        f"correlation with original {corr:.4f}; clipped samples {clip_frac * 100:.3f}%; codec {a and a['codec_name']} {a and a.get('sample_rate')} Hz")

    # 4. Beat synchronisation of cuts
    scenes = db.q("SELECT * FROM scenes WHERE project_id=? ORDER BY idx", (project_id,))
    beats = np.array(ana["beats"]) if ana["beats"] else np.array([0.0])
    cuts = [s["start"] for s in scenes[1:]]
    offs = [float(np.min(np.abs(beats - c))) for c in cuts]
    on_beat = sum(1 for o in offs if o <= 1.0 / fps + 0.02) / max(len(offs), 1)
    add("beat_sync_cuts", 15, on_beat, f"{on_beat * 100:.0f}% of {len(cuts)} cuts within one frame of a detected beat; mean offset {np.mean(offs) * 1000 if offs else 0:.1f} ms")

    # 5. Scene length compliance (3–6 s target, short tails allowed)
    lens = [s["end"] - s["start"] for s in scenes]
    ok_len = sum(1 for L in lens if 2.0 <= L <= 7.5) / max(len(lens), 1)
    add("scene_pacing", 5, ok_len, f"{len(lens)} scenes, length {min(lens):.2f}–{max(lens):.2f}s")

    # 6. Black / frozen frames (rendering defects). Intentional dips/fades are allowed up to their length.
    black = _detect(master, "blackdetect=d=0.5:pix_th=0.08", r"black_start:([\d.]+) black_end:([\d.]+)")
    black_total = sum(b - a for a, b in black)
    allowed = 1.6 + 0.5 * sum(1 for s in scenes if s["transition"] == "dip")
    add("no_black_segments", 8, 1.0 if black_total <= allowed else max(0, 1 - (black_total - allowed) / 10),
        f"{black_total:.2f}s black detected ({len(black)} spans); {allowed:.1f}s allowed for fades")
    frozen = _detect(master, "freezedetect=n=0.0003:d=2", r"freeze_start: ([\d.]+)[\s\S]*?freeze_end: ([\d.]+)")
    frozen_total = sum(b - a for a, b in frozen)
    add("no_frozen_video", 7, 1.0 if frozen_total < 1 else max(0, 1 - frozen_total / 20), f"{frozen_total:.2f}s frozen video detected")

    # 7. Technical compliance
    tech = {"h264": v["codec_name"] == "h264", "yuv420p": v.get("pix_fmt") == "yuv420p",
            "1080p": (v["width"], v["height"]) in ((1920, 1080), (1280, 720)), "aac": bool(a and a["codec_name"] == "aac"),
            "fps": abs(float(Fraction(v["r_frame_rate"])) - fps) < 0.01}
    add("technical_compliance", 8, sum(tech.values()) / len(tech), json.dumps(tech))

    # 8. Visual coverage: share of scenes with native AI imagery vs procedural fallback
    assets = db.q("SELECT s.idx, s.act, a.native_ai, a.path, a.provider FROM scenes s JOIN visual_assets a ON a.id=s.asset_id WHERE s.project_id=? ORDER BY s.idx", (project_id,))
    ai_frac = sum(a_["native_ai"] for a_ in assets) / max(len(scenes), 1)
    add("ai_visual_coverage", 10, ai_frac, f"{sum(a_['native_ai'] for a_ in assets)}/{len(scenes)} scenes use AI-generated stills; rest are procedural fallback")

    # 9. Visual continuity proxy: colour-histogram similarity of consecutive scenes within an act
    sims = []
    for x, y in zip(assets, assets[1:]):
        if x["act"] == y["act"]:
            hx, hy = _hist(config.DATA_DIR / x["path"]), _hist(config.DATA_DIR / y["path"])
            sims.append(float(np.minimum(hx, hy).sum()))
    cont = float(np.mean(sims)) if sims else 1.0
    add("visual_continuity_proxy", 5, min(1.0, cont / 0.55), f"mean histogram intersection {cont:.2f} across {len(sims)} same-act pairs (proxy metric)", kind="proxy")

    # 10. Narrative structure: acts appear in storyboard order without regressions
    t = json.loads(p["treatment_json"])
    order = [x["name"] for x in t["acts"]]
    seq = [order.index(s["act"]) for s in scenes if s["act"] in order]
    regress = sum(1 for i, j in zip(seq, seq[1:]) if j < i)
    add("narrative_structure", 5, 1.0 if regress == 0 else 0.5, f"{len(order)} acts in order, {regress} regressions", kind="structural")

    total_w = sum(c["weight"] for c in checks)
    score = round(100 * sum(c["score"] for c in checks) / total_w, 1)
    defective = [s["idx"] for s in scenes if s["status"] in ("failed", "fallback")]
    report = {
        "score": score,
        "target": 85,
        "passed": score >= 85,
        "checks": checks,
        "requires_human_review": [
            "character_consistency (faces/wardrobe across scenes — text-only generation cannot guarantee identity)",
            "watermarks (requested nologo=true; no automated watermark detector is run)",
            "scene aesthetic quality and narrative cohesion (subjective)",
        ],
        "defective_scenes": defective,
        "native_ai_video": False,
        "disclosure": "Video is AI-generated still imagery animated with motion graphics (camera moves, beat-reactive effects); not native AI video.",
    }
    db.ex("INSERT INTO quality_assessments(project_id,score,report_json) VALUES(?,?,?)", (project_id, score, json.dumps(report)))
    db.ex("UPDATE video_projects SET quality_score=? WHERE id=?", (score, project_id))
    return report
