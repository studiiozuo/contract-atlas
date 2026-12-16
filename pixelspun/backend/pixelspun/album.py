"""Album factory: batch import, unified identity, per-track projects, album trailer."""
from __future__ import annotations

import json

from . import config, db, media, pipeline


def create_album(artist_id: int, title: str, aesthetic: str, brief: str) -> int:
    identity = {"aesthetic": aesthetic, "brief": brief, "note": "All tracks share aesthetic, palette, characters (per artist) and title-card design"}
    return db.ex("INSERT INTO albums(artist_id,title,aesthetic,identity_json) VALUES(?,?,?,?)",
                 (artist_id, title, aesthetic, json.dumps(identity)))


def album_status(album_id: int) -> dict:
    a = db.q1("SELECT * FROM albums WHERE id=?", (album_id,))
    projs = db.q("SELECT id, title, stage, status, quality_score FROM video_projects WHERE album_id=? ORDER BY id", (album_id,))
    return {**a, "projects": projs}


def maybe_trailer(album_id: int) -> None:
    projs = db.q("SELECT stage FROM video_projects WHERE album_id=?", (album_id,))
    if projs and all(p["stage"] in ("READY_FOR_APPROVAL", "PUBLISHING", "PUBLISHED") for p in projs):
        if not db.q1("SELECT 1 FROM tasks WHERE kind='album_trailer' AND payload=? AND status IN ('queued','running','done')",
                     (json.dumps({"album_id": album_id}),)):
            pipeline.enqueue(None, "album_trailer", {"album_id": album_id})


def build_trailer(album_id: int, per_track: float = 5.0) -> str:
    """Album trailer assembled from completed footage: the highest-energy downbeat window of each track."""
    projs = db.q("""SELECT p.*, s.analysis_path FROM video_projects p JOIN songs s ON s.id=p.song_id
                    WHERE p.album_id=? AND p.master_path IS NOT NULL ORDER BY s.track_no, p.id""", (album_id,))
    out_dir = config.DATA_DIR / "renders" / f"album{album_id}"
    out_dir.mkdir(parents=True, exist_ok=True)
    parts = []
    for i, p in enumerate(projs):
        ana = json.loads((config.DATA_DIR / p["analysis_path"]).read_text())
        L = min(per_track, ana["duration"])
        cands = [d for d in ana["downbeats"] if d + L <= ana["duration"]] or [0.0]
        st = max(cands, key=lambda s: sum(v for t, v in ana["energy_curve"] if s <= t <= s + L))
        part = out_dir / f"part_{i:02d}.mp4"
        media.ffmpeg("-ss", f"{st:.3f}", "-i", str(config.DATA_DIR / p["master_path"]), "-t", f"{L:.3f}",
                     "-vf", f"fade=t=in:st=0:d=0.25,fade=t=out:st={L - 0.3:.3f}:d=0.3,format=yuv420p",
                     "-af", f"afade=t=in:st=0:d=0.2,afade=t=out:st={L - 0.35:.3f}:d=0.35",
                     "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-r", str(config.FPS),
                     "-c:a", "aac", "-b:a", "256k", "-ar", "48000", str(part))
        parts.append(part)
    lst = out_dir / "trailer.txt"
    lst.write_text("".join(f"file '{x.resolve()}'\n" for x in parts))
    trailer = out_dir / "album_trailer.mp4"
    media.ffmpeg("-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", "-movflags", "+faststart", str(trailer))
    a = db.q1("SELECT identity_json FROM albums WHERE id=?", (album_id,))
    ident = json.loads(a["identity_json"])
    ident["trailer"] = str(trailer.relative_to(config.DATA_DIR))
    db.ex("UPDATE albums SET identity_json=? WHERE id=?", (json.dumps(ident), album_id))
    db.emit(None, "album", album_id=album_id, trailer=ident["trailer"])
    return ident["trailer"]

