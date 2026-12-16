"""AGENT 01 — Suno import: files, authorized URLs, albums; metadata, cover art, dedupe."""
from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path
from urllib.parse import urlparse

import httpx

from .. import config, db, media

ALLOWED_EXT = {".mp3", ".wav", ".m4a", ".flac", ".ogg"}
# Suno share/download hosts. Only direct audio downloads the user is entitled to are fetched.
SUNO_HOSTS = ("suno.com", "suno.ai", "cdn1.suno.ai", "cdn2.suno.ai", "audiopipe.suno.ai")
MAX_BYTES = 200 * 1024 * 1024


class ImportErrorUser(ValueError):
    pass


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def get_or_create_artist(name: str) -> int:
    name = (name or "Unknown Artist").strip()
    r = db.q1("SELECT id FROM artists WHERE name=?", (name,))
    return r["id"] if r else db.ex("INSERT INTO artists(name) VALUES(?)", (name,))


def import_file(tmp_path: Path, original_name: str, *, title: str | None = None, artist: str | None = None,
                lyrics: str | None = None, album_id: int | None = None, track_no: int | None = None,
                commercial_use: str = "unknown", source: str = "upload", source_url: str | None = None) -> dict:
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXT:
        raise ImportErrorUser(f"Unsupported audio format {ext}; upload MP3 or WAV")
    try:
        info = media.probe(tmp_path)
    except media.FFmpegError as e:
        raise ImportErrorUser("File is not decodable audio") from e
    astreams = [s for s in info["streams"] if s["codec_type"] == "audio"]
    if not astreams:
        raise ImportErrorUser("No audio stream found")
    sha = _sha256(tmp_path)
    dup = db.q1("SELECT * FROM songs WHERE sha256=?", (sha,))
    if dup:
        tmp_path.unlink(missing_ok=True)
        return {"song": dup, "duplicate": True}

    tags = {k.lower(): v for k, v in (info["format"].get("tags") or {}).items()}
    song_dir = config.DATA_DIR / "songs" / sha[:16]
    song_dir.mkdir(parents=True, exist_ok=True)
    dest = song_dir / f"audio{ext}"
    shutil.move(str(tmp_path), dest)

    cover = None
    if any(s["codec_type"] == "video" for s in info["streams"]):  # embedded artwork
        try:
            media.ffmpeg("-i", str(dest), "-an", "-frames:v", "1", str(song_dir / "cover.jpg"))
            cover = str((song_dir / "cover.jpg").relative_to(config.DATA_DIR))
        except media.FFmpegError:
            cover = None
    lyrics_tag = tags.get("lyrics") or tags.get("unsyncedlyrics") or next((v for k, v in tags.items() if k.startswith("lyrics")), None)
    title = title or tags.get("title") or Path(original_name).stem
    artist_name = artist or tags.get("artist") or "Unknown Artist"
    artist_id = get_or_create_artist(artist_name)
    meta = {"tags": tags, "codec": astreams[0].get("codec_name"), "sample_rate": astreams[0].get("sample_rate"),
            "channels": astreams[0].get("channels"), "bit_rate": info["format"].get("bit_rate"),
            "original_name": original_name, "suno_detected": "suno" in json.dumps(tags).lower()}
    sid = db.ex("""INSERT INTO songs(artist_id,album_id,track_no,title,source,source_url,file_path,sha256,format,duration,cover_path,
                   lyrics_manual,metadata_json,commercial_use) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (artist_id, album_id, track_no, title, source, source_url, str(dest.relative_to(config.DATA_DIR)), sha,
                 ext[1:], float(info["format"]["duration"]), cover, lyrics or lyrics_tag, json.dumps(meta), commercial_use))
    return {"song": db.q1("SELECT * FROM songs WHERE id=?", (sid,)), "duplicate": False}


def import_url(url: str, **kw) -> dict:
    u = urlparse(url)
    if u.scheme != "https" or not any(u.hostname == h or (u.hostname or "").endswith("." + h) for h in SUNO_HOSTS):
        raise ImportErrorUser("Only https Suno download URLs (suno.com / *.suno.ai) are accepted")
    tmp = config.DATA_DIR / "uploads" / hashlib.sha1(url.encode()).hexdigest()
    try:
        with httpx.stream("GET", url, follow_redirects=True, timeout=120) as r:
            if r.status_code != 200:
                raise ImportErrorUser(f"Download failed: HTTP {r.status_code} (is the song public and downloadable?)")
            ctype = r.headers.get("content-type", "")
            if not (ctype.startswith("audio") or ctype == "application/octet-stream"):
                raise ImportErrorUser(f"URL did not return audio (content-type {ctype}); use the song's direct MP3/WAV download link")
            size = 0
            with open(tmp, "wb") as f:
                for chunk in r.iter_bytes():
                    size += len(chunk)
                    if size > MAX_BYTES:
                        raise ImportErrorUser("File too large")
                    f.write(chunk)
    except httpx.HTTPError as e:
        raise ImportErrorUser(f"Download failed: {e}") from e
    name = Path(u.path).name or "suno.mp3"
    if Path(name).suffix.lower() not in ALLOWED_EXT:
        name += ".mp3"
    return import_file(tmp, name, source="url", source_url=url, **kw)
