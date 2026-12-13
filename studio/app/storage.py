"""File storage for customer uploads, renders and deliverables.

Supabase Storage (private bucket, signed URLs) when configured; otherwise a local
directory served only through authenticated routes.
"""
from __future__ import annotations

import mimetypes
import re
import secrets
from pathlib import Path

import httpx

from .config import get_settings

ALLOWED_UPLOAD = {".png", ".jpg", ".jpeg", ".webp", ".svg", ".pdf", ".ai", ".eps", ".mp4", ".mov",
                  ".mp3", ".wav", ".m4a", ".zip", ".txt", ".docx"}
MAX_UPLOAD_BYTES = 200 * 1024 * 1024


def safe_name(name: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(name).name)[:120]
    return stem or "file"


def put(prefix: str, filename: str, data: bytes, content_type: str | None = None) -> dict:
    s = get_settings()
    key = f"{prefix.strip('/')}/{secrets.token_hex(6)}-{safe_name(filename)}"
    ctype = content_type or mimetypes.guess_type(filename)[0] or "application/octet-stream"
    if s.use_supabase:
        r = httpx.post(f"{s.supabase_url}/storage/v1/object/{s.supabase_bucket}/{key}", content=data,
                       headers={"Authorization": f"Bearer {s.supabase_service_key}", "Content-Type": ctype,
                                "x-upsert": "false"}, timeout=120)
        if r.status_code >= 400:
            raise RuntimeError(f"Storage upload failed: {r.status_code} {r.text[:200]}")
        return {"key": key, "backend": "supabase", "content_type": ctype, "size": len(data)}
    path = Path(s.local_media_dir) / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return {"key": key, "backend": "local", "content_type": ctype, "size": len(data)}


def put_file(prefix: str, local_path: str) -> dict:
    return put(prefix, Path(local_path).name, Path(local_path).read_bytes())


def local_path(key: str) -> Path:
    base = Path(get_settings().local_media_dir).resolve()
    p = (base / key).resolve()
    if base not in p.parents:
        raise ValueError("invalid key")
    return p


def signed_url(key: str, expires_in: int = 3600) -> str:
    s = get_settings()
    if s.use_supabase:
        r = httpx.post(f"{s.supabase_url}/storage/v1/object/sign/{s.supabase_bucket}/{key}",
                       json={"expiresIn": expires_in},
                       headers={"Authorization": f"Bearer {s.supabase_service_key}"}, timeout=30)
        if r.status_code >= 400:
            raise RuntimeError(f"Could not sign URL: {r.status_code}")
        return f"{s.supabase_url}/storage/v1{r.json()['signedURL']}"
    from .auth import sign
    import time
    return f"/media/{sign({'k': key, 'exp': int(time.time()) + expires_in})}"


def fetch_to(key_or_url: str, dest: Path) -> Path:
    """Materialise a stored object or https URL as a local file for FFmpeg."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if key_or_url.startswith("https://"):
        from .integrations.website import assert_public
        assert_public(key_or_url)
        with httpx.stream("GET", key_or_url, timeout=300, follow_redirects=True) as r:
            r.raise_for_status()
            with open(dest, "wb") as f:
                for chunk in r.iter_bytes():
                    f.write(chunk)
        return dest
    s = get_settings()
    if s.use_supabase:
        r = httpx.get(f"{s.supabase_url}/storage/v1/object/{s.supabase_bucket}/{key_or_url}",
                      headers={"Authorization": f"Bearer {s.supabase_service_key}"}, timeout=300)
        r.raise_for_status()
        dest.write_bytes(r.content)
        return dest
    dest.write_bytes(local_path(key_or_url).read_bytes())
    return dest
