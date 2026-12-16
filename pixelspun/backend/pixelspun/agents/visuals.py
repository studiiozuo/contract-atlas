"""AGENT 05 — AI visual production: character reference sheets first, then scene stills.

Continuity tools actually applied: one fixed base seed per character, identical character
description + wardrobe tokens in every prompt, one shared style/palette string, reusable
location descriptions, and asset caching (identical prompt+seed → reused, also across an
album). Image-conditioned identity locking (IP-Adapter / reference images) needs the
ComfyUI GPU worker; Pollinations is text-only, so reference sheets guide QC/humans, not the model.
"""
from __future__ import annotations

import json

from .. import config, db
from ..providers import registry
from ..providers.base import ImageRequest, ProviderUnavailable

GEN_W, GEN_H = 1536, 864


def _project(pid: int) -> dict:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (pid,))
    song = db.q1("SELECT commercial_use FROM songs WHERE id=?", (p["song_id"],)) if p["song_id"] else None
    p["_commercial"] = bool(song and song["commercial_use"] == "commercial")
    return p


def character_sheets(project_id: int) -> list[dict]:
    p = _project(project_id)
    t = json.loads(p["treatment_json"])
    used = {s["character"] for s in db.q("SELECT DISTINCT character FROM scenes WHERE project_id=?", (project_id,))}
    out = []
    for c in t["characters"]:
        if c["name"] not in used:
            continue
        row = db.q1("SELECT * FROM characters WHERE id=?", (c["id"],))
        if row["reference_asset_id"]:
            a = db.q1("SELECT * FROM visual_assets WHERE id=?", (row["reference_asset_id"],))
            if a and (config.DATA_DIR / a["path"]).exists():
                out.append(a)  # reuse identity across videos / album tracks
                continue
        prompt = (f"character reference sheet of {c['description']}, wearing {c['wardrobe'].split(':')[-1]}, "
                  f"full body front view and three-quarter view side by side, neutral studio backdrop. {t['aesthetic']['style']}. "
                  f"consistent proportions, color palette {', '.join(t['color_palette'])}, original character design")
        req = ImageRequest(prompt=prompt, negative=t["aesthetic"]["negative"], width=GEN_W, height=GEN_H, seed=c["seed"],
                           out_path=config.DATA_DIR / "assets" / f"p{project_id}" / f"char_{c['id']}.jpg",
                           palette=t["color_palette"])
        asset = registry.generate_image(p, req, kind="character_sheet")
        if asset["native_ai"]:
            db.ex("UPDATE characters SET reference_asset_id=? WHERE id=?", (asset["id"], c["id"]))
        db.emit(project_id, "character_sheet", character=c["name"], asset_id=asset["id"], provider=asset["provider"])
        out.append(asset)
    return out


def generate_scene(scene_id: int) -> dict:
    s = db.q1("SELECT * FROM scenes WHERE id=?", (scene_id,))
    p = _project(s["project_id"])
    t = json.loads(p["treatment_json"])
    db.ex("UPDATE scenes SET status='generating', error=NULL, updated_at=datetime('now') WHERE id=?", (scene_id,))
    db.emit(p["id"], "scene", scene_id=scene_id, idx=s["idx"], status="generating")
    refs = json.loads(s["reference_assets"] or "{}")
    if refs.get("character_id"):
        ch = db.q1("SELECT reference_asset_id FROM characters WHERE id=?", (refs["character_id"],))
        if ch and ch["reference_asset_id"]:
            refs["character_sheet_asset_id"] = ch["reference_asset_id"]
            db.ex("UPDATE scenes SET reference_assets=? WHERE id=?", (json.dumps(refs), scene_id))
    prefer = s["provider"] if s["provider"] not in (None, "", "auto") else None
    req = ImageRequest(prompt=s["image_prompt"], negative=s["negative_prompt"] or "", width=GEN_W, height=GEN_H,
                       seed=s["seed"], out_path=config.DATA_DIR / "assets" / f"p{p['id']}" / f"scene_{s['idx']:03d}_{s['seed']}.jpg",
                       palette=t["color_palette"])
    try:
        asset = registry.generate_image(p, req, scene_id=scene_id, prefer=prefer)
    except ProviderUnavailable as e:
        db.ex("UPDATE scenes SET status='failed', error=?, updated_at=datetime('now') WHERE id=?", (str(e)[:2000], scene_id))
        db.emit(p["id"], "scene", scene_id=scene_id, idx=s["idx"], status="failed")
        raise
    status = "done" if asset["native_ai"] else "fallback"
    db.ex("UPDATE scenes SET asset_id=?, status=?, updated_at=datetime('now') WHERE id=?",
          (asset["id"], status, scene_id))
    db.emit(p["id"], "scene", scene_id=scene_id, idx=s["idx"], status=status, provider=asset["provider"], asset_id=asset["id"])
    return asset
