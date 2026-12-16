"""AGENT 04 — Storyboard director: beat-aligned 3–6 s scenes with full prompts."""
from __future__ import annotations

import bisect
import json

from .. import db
from .analysis import load
from .presets import CAMERA_LANGUAGE

MIN_LEN, MAX_LEN, TARGET = 3.0, 6.0, 4.2

CHAR_MOVES = {
    "Origins": ["walking alone against the wind, hood up", "counting crumpled bills under a street lamp", "staring up at distant towers"],
    "The Spark": ["typing furiously on a battered laptop", "sketching a logo in a notebook", "eyes lit by code on the screen"],
    "The Studio": ["pointing at storyboards while the crew draws", "high-fiving an animator", "reviewing an anime frame on a huge monitor"],
    "The Agency": ["striding through the agency floor", "launching a campaign on a giant LED wall", "taking a call while dashboards spike"],
    "The Markets": ["buttoning his suit jacket before entering", "presenting to investors at the boardroom table", "watching the ticker turn green"],
    "The Empire": ["standing at the window overlooking the city", "turning to camera with a calm smile", "walking the penthouse at night"],
}
SHOTS = {"low": ["wide establishing shot", "medium wide shot"], "mid": ["medium shot", "low angle medium shot", "over-the-shoulder shot"],
         "high": ["dynamic low angle close-up", "dutch angle medium close-up", "hero shot"]}


def _energy_at(curve: list, a: float, b: float) -> float:
    vals = [v for t, v in curve if a <= t <= b]
    return sum(vals) / len(vals) if vals else 0.5


def _tier(e: float) -> str:
    return "high" if e > 0.66 else "mid" if e > 0.4 else "low"


def cut_points(duration: float, beats: list[float], downbeats: list[float], section_starts: list[float]) -> list[float]:
    def snap(t: float) -> float:
        if not beats:
            return t
        i = bisect.bisect_left(beats, t)
        cands = [beats[j] for j in (i - 1, i) if 0 <= j < len(beats)]
        return min(cands, key=lambda b: abs(b - t))

    forced = sorted({round(snap(s), 3) for s in section_starts if 0 < s < duration})
    cuts = [0.0]
    cur = 0.0
    while duration - cur > MAX_LEN:
        f = [x for x in forced if cur + 1.5 <= x <= cur + MAX_LEN]
        if f:
            nxt = f[0]
        else:
            win = [d for d in downbeats if cur + MIN_LEN <= d <= cur + MAX_LEN] or [b for b in beats if cur + MIN_LEN <= b <= cur + MAX_LEN]
            nxt = min(win, key=lambda d: abs(d - (cur + TARGET))) if win else cur + TARGET
        cuts.append(round(nxt, 3))
        cur = nxt
    if duration - cur < 2.0 and len(cuts) > 1:
        cuts.pop()  # merge short tail into previous scene
    cuts.append(round(duration, 3))
    return cuts


def build_storyboard(project_id: int) -> list[dict]:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (project_id,))
    song = db.q1("SELECT * FROM songs WHERE id=?", (p["song_id"],))
    ana = load(song)
    t = json.loads(p["treatment_json"])
    pre = t["aesthetic"]
    chars = t["characters"]
    lead = chars[0]
    cuts = cut_points(ana["duration"], ana["beats"], ana["downbeats"], [s["start"] for s in ana["sections"]])
    section_starts = {round(s["start"], 1) for s in ana["sections"]}
    segs = ana["lyrics"]["segments"]
    scenes = []
    rot = {"low": 0, "mid": 0, "high": 0}
    for i, (a, b) in enumerate(zip(cuts[:-1], cuts[1:])):
        mid = (a + b) / 2
        sec = next((s for s in ana["sections"] if s["start"] <= mid < s["end"]), ana["sections"][-1])
        act = next((x for x in t["acts"] if x["start"] <= mid < x["end"]), t["acts"][-1])
        e = _energy_at(ana["energy_curve"], a, b)
        tier = _tier(e)
        cam = CAMERA_LANGUAGE[tier][rot[tier] % len(CAMERA_LANGUAGE[tier])]
        rot[tier] += 1
        lyr = " ".join(s["text"] for s in segs if s["start"] < b and s["end"] > a).strip()
        establishing = sec["label"] in ("intro", "instrumental", "outro") and i % 2 == 0
        if establishing:
            char = None
        elif act["name"] in ("The Studio", "The Agency") and i % 3 == 2:
            char = chars[2 if len(chars) > 2 else 0]
        elif act["name"] in ("The Spark", "The Markets") and i % 4 == 3 and len(chars) > 1:
            char = chars[1]
        else:
            char = lead
        locs = [act["primary_location"]] + act.get("secondary_locations", [])
        loc_key = locs[0] if i % 3 != 2 or len(locs) == 1 else locs[1 + (i // 3) % (len(locs) - 1)]
        loc_desc = t["locations"].get(loc_key, loc_key.replace("_", " "))
        moves = CHAR_MOVES.get(act["name"], ["looking into the distance"])
        cmove = moves[i % len(moves)] if char else "no characters, environment only"
        shot = SHOTS[tier][i % len(SHOTS[tier])] if char else "wide establishing shot"
        wardrobe = ""
        if char:
            wardrobe = char["wardrobe"]
            if char is lead and "→" in wardrobe:
                early, late = [w.strip() for w in wardrobe.split(":", 1)[-1].split("→")]
                wardrobe = early if act["name"] in ("Origins", "The Spark") else late
        subject = f"{char['description']}, wearing {wardrobe}, {cmove}" if char else "no people"
        hint = f", visual motif inspired by the lyric \"{lyr[:80]}\"" if lyr else ""
        # subject first: CLIP-based models only read the first ~77 tokens
        img_prompt = (f"{shot} of {subject}, in {loc_desc}. {pre['style']}. {pre['lighting']}. "
                      f"color palette {', '.join(pre['palette'])}, {sec['emotion']} mood{hint}. original character design, 16:9 cinematic frame")
        vid_prompt = f"{cam.replace('_', ' ')} camera move; {cmove}; subtle environmental motion (rain, haze, screen flicker); {sec['emotion']} energy"
        is_section_start = round(a, 1) in section_starts and i > 0
        if is_section_start and sec["label"] == "chorus":
            trans = "flash"
        elif is_section_start and e < 0.45:
            trans = "dip"
        elif tier == "high" and any(abs(h - a) < 0.08 for h in ana["bass_hits"]):
            trans = "zoom_punch" if i % 2 else "glitch"
        else:
            trans = "cut"
        hits = [round(h - a, 3) for h in ana["bass_hits"] if a + 0.05 < h < b - 0.05]
        seed = (char["seed"] if char else 7919 * (len(loc_key) + 1)) + i
        scenes.append(dict(idx=i, start=a, end=b, section=sec["label"], act=act["name"], lyrics=lyr,
                           character=char["name"] if char else "", location=loc_key, camera_move=cam,
                           character_move=cmove, image_prompt=img_prompt, video_prompt=vid_prompt,
                           negative_prompt=pre["negative"], transition=trans, provider="auto",
                           reference_assets=json.dumps({"character_id": char["id"]} if char else {}),
                           seed=seed, energy=round(e, 3), bass_hits=json.dumps(hits[:16])))
    # Asset reuse (saves free quota): a later shot of the same character+location in the same act
    # re-uses an earlier still with a different camera move — reads as a cut-in, not a repeat.
    reuse_ratio = float(db.get_setting("asset_reuse_ratio", 0.34))
    if reuse_ratio > 0:
        step = max(2, round(1 / reuse_ratio))
        for i, s in enumerate(scenes):
            if i % step != step - 1:
                continue
            for j in (i - 1, i - 2):
                o = scenes[j] if j >= 0 else None
                if (o and o["act"] == s["act"] and o["location"] == s["location"] and o["character"] == s["character"]
                        and "reuse_scene_idx" not in json.loads(o["reference_assets"])):
                    ref = json.loads(s["reference_assets"])
                    ref["reuse_scene_idx"] = j
                    s["reference_assets"] = json.dumps(ref)
                    s["image_prompt"], s["seed"] = o["image_prompt"], o["seed"]
                    if s["camera_move"] == o["camera_move"]:
                        s["camera_move"] = "push_in" if o["camera_move"] != "push_in" else "pan_left"
                    break
    with db.tx() as c:
        c.execute("DELETE FROM scenes WHERE project_id=?", (project_id,))
        for s in scenes:
            cols = ",".join(s.keys())
            c.execute(f"INSERT INTO scenes(project_id,{cols}) VALUES(?,{','.join('?' * len(s))})", (project_id, *s.values()))
    return db.q("SELECT * FROM scenes WHERE project_id=? ORDER BY idx", (project_id,))
