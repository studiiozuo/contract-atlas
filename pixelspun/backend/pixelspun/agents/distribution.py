"""AGENT 08 — Distribution: platform metadata, approval gate, publishing, manual packages."""
from __future__ import annotations

import hashlib
import json
import re
import zipfile

from .. import config, db
from ..publishers import youtube

PLATFORMS = {
    "youtube":         {"label": "YouTube", "output": "master_16x9", "direct": "official YouTube Data API v3 (OAuth)"},
    "youtube_shorts":  {"label": "YouTube Shorts", "output": "clip_30s_1", "direct": "official YouTube Data API v3 (OAuth)"},
    "tiktok":          {"label": "TikTok", "output": "clip_30s_1", "direct": None,
                        "why": "TikTok Content Posting API needs an approved developer app + audit for public posts"},
    "instagram_reels": {"label": "Instagram Reels", "output": "clip_30s_1", "direct": None,
                        "why": "Instagram Graph API needs a Business/Creator account linked to a Facebook app with instagram_content_publish approval"},
    "facebook_reels":  {"label": "Facebook Reels", "output": "clip_30s_1", "direct": None,
                        "why": "Facebook Reels API needs a Page token from an app with pages_manage_posts approval"},
    "wordpress":       {"label": "WordPress media library", "output": "master_16x9", "direct": "WordPress plugin sideload (media_handle_sideload)"},
}

DISCLOSURE = ("AI disclosure: visuals were generated with AI image models and animated with motion graphics; "
              "the song was created by the artist with Suno. Characters are original and fictional.")


def _tags(words: list[str]) -> list[str]:
    return [re.sub(r"[^a-z0-9]", "", w.lower()) for w in words if re.sub(r"[^a-z0-9]", "", w.lower())]


def metadata(project_id: int) -> dict:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (project_id,))
    song = db.q1("SELECT s.*, a.name artist FROM songs s LEFT JOIN artists a ON a.id=s.artist_id WHERE s.id=?", (p["song_id"],))
    t = json.loads(p["treatment_json"] or "{}")
    artist, title = song["artist"], song["title"]
    kw = t.get("lyric_keywords", [])[:6]
    style = t.get("aesthetic", {}).get("label", p["aesthetic"])
    base_tags = _tags([artist.replace(" ", ""), title.replace(" ", ""), "musicvideo", "aimusicvideo", "hiphop", "anime", "newmusic"] + kw)
    hashtags = " ".join("#" + x for x in dict.fromkeys(base_tags))[:300]
    acts = " → ".join(a["name"] for a in t.get("acts", []))
    desc = (f"{artist} — {title} (Official Music Video)\n\n{t.get('concept', '')}\n\nStory: {acts}\nStyle: {style}\n\n"
            f"{DISCLOSURE}\n\n{hashtags}")
    return {
        "youtube": {"title": f"{artist} - {title} (Official Music Video)"[:100], "description": desc[:4900],
                    "tags": list(dict.fromkeys(base_tags + _tags(style.split())))[:25], "hashtags": hashtags,
                    "synthetic_media": True},
        "youtube_shorts": {"title": f"{title} 🔥 #Shorts"[:100], "description": f"{artist} — {title}\n{DISCLOSURE}\n#Shorts {hashtags}"},
        "tiktok": {"caption": f"{title} by {artist} — the full video is on YouTube. {hashtags} #AIart"[:2200], "ai_generated_label": True},
        "instagram_reels": {"caption": f"{title} — {artist}\n\n{t.get('logline', '')[:300]}\n\n{DISCLOSURE}\n{hashtags}"[:2200],
                            "ai_label": "Use Instagram's 'AI info' label when posting"},
        "facebook_reels": {"caption": f"{artist} — {title}\n{DISCLOSURE}\n{hashtags}"[:2200]},
        "wordpress": {"title": f"{artist} — {title}", "caption": DISCLOSURE},
        "seo_keywords": list(dict.fromkeys([artist, title, f"{artist} {title}", "AI music video", style] + kw)),
        "disclosure": DISCLOSURE,
    }


def ensure_jobs(project_id: int) -> list[dict]:
    meta = metadata(project_id)
    for plat, spec in PLATFORMS.items():
        m = meta[plat]
        db.ex("""INSERT INTO publishing_jobs(project_id,platform,output,title,caption,hashtags,description) VALUES(?,?,?,?,?,?,?)
                 ON CONFLICT(project_id,platform) DO NOTHING""",
              (project_id, plat, spec["output"], m.get("title"), m.get("caption"), meta["youtube"]["hashtags"], m.get("description")))
    return db.q("SELECT * FROM publishing_jobs WHERE project_id=? ORDER BY id", (project_id,))


def _sha(path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for c in iter(lambda: f.read(1 << 20), b""):
            h.update(c)
    return h.hexdigest()


class ApprovalRequired(PermissionError):
    pass


def check_approval(p: dict) -> None:
    if db.get_setting("require_approval", True) and not p["approved_at"]:
        raise ApprovalRequired("Project must be approved in the Video Library before publishing")
    if p["stage"] not in ("READY_FOR_APPROVAL", "PUBLISHING", "PUBLISHED"):
        raise ApprovalRequired(f"Project is in stage {p['stage']}; it must pass QC first")


def publish(project_id: int, platforms: list[str]) -> list[dict]:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (project_id,))
    check_approval(p)
    ensure_jobs(project_id)
    outputs = json.loads(p["outputs_json"])
    results = []
    for plat in platforms:
        if plat not in PLATFORMS:
            continue
        job = db.q1("SELECT * FROM publishing_jobs WHERE project_id=? AND platform=?", (project_id, plat))
        if job["status"] == "published":
            results.append({**job, "note": "already published — duplicate upload prevented"})
            continue
        out_rel = outputs.get(job["output"])
        if not out_rel:
            db.ex("UPDATE publishing_jobs SET status='failed', error=? WHERE id=?", (f"output {job['output']} missing", job["id"]))
            continue
        path = config.DATA_DIR / out_rel
        sha = _sha(path)
        dup = db.q1("SELECT * FROM publishing_jobs WHERE platform=? AND content_sha256=? AND status='published' AND id<>?", (plat, sha, job["id"]))
        if dup:
            db.ex("UPDATE publishing_jobs SET status='failed', error=? WHERE id=?", (f"identical file already published as job {dup['id']}: {dup['published_url']}", job["id"]))
            results.append(db.q1("SELECT * FROM publishing_jobs WHERE id=?", (job["id"],)))
            continue
        db.ex("UPDATE publishing_jobs SET content_sha256=?, error=NULL, updated_at=datetime('now') WHERE id=?", (sha, job["id"]))
        acct = db.q1("SELECT * FROM connected_accounts WHERE platform=?", ("youtube" if plat.startswith("youtube") else plat,))
        if plat.startswith("youtube") and acct and acct["status"] == "connected":
            db.ex("UPDATE publishing_jobs SET status='queued' WHERE id=?", (job["id"],))
            db.ex("INSERT INTO tasks(project_id,kind,payload,max_attempts) VALUES(?,?,?,3)", (project_id, "publish_youtube", json.dumps({"job_id": job["id"]})))
        elif plat == "wordpress":
            db.ex("UPDATE publishing_jobs SET status='queued' WHERE id=?", (job["id"],))  # completed by the WP plugin sideload
        else:
            build_package(project_id)
            db.ex("UPDATE publishing_jobs SET status='manual_package', error=? WHERE id=?",
                  (PLATFORMS[plat].get("why", "Account not authorized") + " — ready-to-upload package generated", job["id"]))
        db.emit(project_id, "publish", platform=plat)
        results.append(db.q1("SELECT * FROM publishing_jobs WHERE id=?", (job["id"],)))
    if any(r["status"] in ("queued", "uploading") for r in results):
        db.ex("UPDATE video_projects SET stage='PUBLISHING' WHERE id=?", (project_id,))
    return results


def run_youtube_job(job_id: int) -> None:
    job = db.q1("SELECT * FROM publishing_jobs WHERE id=?", (job_id,))
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (job["project_id"],))
    check_approval(p)
    path = config.DATA_DIR / json.loads(p["outputs_json"])[job["output"]]
    meta = metadata(p["id"])["youtube"]
    title = job["title"] or meta["title"]
    desc = job["description"] or meta["description"]
    db.ex("UPDATE publishing_jobs SET status='uploading' WHERE id=?", (job_id,))

    def prog(frac: float) -> None:
        db.ex("UPDATE publishing_jobs SET progress=? WHERE id=?", (round(frac * 100, 1), job_id))
        db.emit(p["id"], "publish_progress", job_id=job_id, progress=round(frac * 100, 1))

    url = youtube.upload(path, title, desc, meta["tags"], privacy=db.get_setting("youtube_privacy", "private"), progress=prog,
                         thumbnail=config.DATA_DIR / json.loads(p["outputs_json"]).get("thumbnail", "") if job["platform"] == "youtube" else None)
    complete(job_id, url)


def complete(job_id: int, url: str) -> None:
    db.ex("UPDATE publishing_jobs SET status='published', progress=100, published_url=?, updated_at=datetime('now') WHERE id=?", (url, job_id))
    job = db.q1("SELECT * FROM publishing_jobs WHERE id=?", (job_id,))
    db.emit(job["project_id"], "publish", platform=job["platform"], status="published", url=url)
    pending = db.q1("SELECT COUNT(*) n FROM publishing_jobs WHERE project_id=? AND status IN ('queued','uploading')", (job["project_id"],))["n"]
    if not pending:
        db.ex("UPDATE video_projects SET stage='PUBLISHED' WHERE id=?", (job["project_id"],))


def build_package(project_id: int) -> str:
    p = db.q1("SELECT * FROM video_projects WHERE id=?", (project_id,))
    outputs = json.loads(p["outputs_json"])
    meta = metadata(project_id)
    out = config.DATA_DIR / "packages" / f"project_{project_id}_release.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
        for name, rel in outputs.items():
            f = config.DATA_DIR / rel
            if f.exists():
                z.write(f, f"media/{f.name}")
        z.writestr("metadata.json", json.dumps(meta, indent=2))
        for plat in ("youtube", "youtube_shorts", "tiktok", "instagram_reels", "facebook_reels"):
            m = meta[plat]
            z.writestr(f"captions/{plat}.txt", "\n\n".join(str(v) for v in m.values()))
        z.writestr("README.txt", "Upload guide\n\n- YouTube: master_*.mp4 + thumbnail + captions/youtube.txt (enable 'Altered or synthetic content').\n"
                   "- Shorts / TikTok / Reels: clip_30s_*.mp4 or clip_15s_*.mp4 + matching caption file; turn on each platform's AI-generated label.\n"
                   "- lyrics.srt can be uploaded as subtitles.\n")
    return str(out.relative_to(config.DATA_DIR))
