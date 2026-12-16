"""YouTube Data API v3 — OAuth 2.0 (installed/web app) + resumable upload.

Requires you to create a Google Cloud OAuth client (YouTube Data API v3 enabled) and store
client_id / client_secret via POST /api/accounts/youtube. Unverified apps upload as private
only until Google's audit; the default privacy here is 'private' anyway.
"""
from __future__ import annotations

import json
import time
from pathlib import Path
from urllib.parse import urlencode

import httpx

from .. import config, db, security

AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
SCOPES = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly"


def _acct() -> tuple[dict, dict]:
    a = db.q1("SELECT * FROM connected_accounts WHERE platform='youtube'")
    if not a:
        raise PermissionError("YouTube is not configured")
    return a, security.decrypt_json(a["credentials_enc"])


def redirect_uri() -> str:
    return f"{config.PUBLIC_BASE_URL}/oauth/youtube/callback"


def auth_url() -> str:
    a, cred = _acct()
    st = security.sign("oauth:youtube", 900)
    return AUTH + "?" + urlencode({"client_id": cred["client_id"], "redirect_uri": redirect_uri(), "response_type": "code",
                                   "scope": SCOPES, "access_type": "offline", "prompt": "consent",
                                   "state": f"{st['exp']}.{st['sig']}"})


def exchange(code: str, state: str) -> None:
    exp, _, sig = state.partition(".")
    if not security.verify("oauth:youtube", exp, sig):
        raise PermissionError("Invalid OAuth state")
    a, cred = _acct()
    r = httpx.post(TOKEN, data={"code": code, "client_id": cred["client_id"], "client_secret": cred["client_secret"],
                                "redirect_uri": redirect_uri(), "grant_type": "authorization_code"}, timeout=30)
    r.raise_for_status()
    tok = r.json()
    cred.update({"refresh_token": tok.get("refresh_token", cred.get("refresh_token")), "access_token": tok["access_token"],
                 "expires_at": time.time() + tok.get("expires_in", 3600) - 60})
    ch = httpx.get("https://www.googleapis.com/youtube/v3/channels", params={"part": "snippet", "mine": "true"},
                   headers={"Authorization": f"Bearer {tok['access_token']}"}, timeout=30).json()
    name = (ch.get("items") or [{}])[0].get("snippet", {}).get("title", "YouTube channel")
    db.ex("UPDATE connected_accounts SET status='connected', account_name=?, permissions=?, credentials_enc=?, updated_at=datetime('now') WHERE id=?",
          (name, "youtube.upload, youtube.readonly", security.encrypt_json(cred), a["id"]))


def _token() -> str:
    a, cred = _acct()
    if cred.get("access_token") and cred.get("expires_at", 0) > time.time():
        return cred["access_token"]
    r = httpx.post(TOKEN, data={"client_id": cred["client_id"], "client_secret": cred["client_secret"],
                                "refresh_token": cred["refresh_token"], "grant_type": "refresh_token"}, timeout=30)
    r.raise_for_status()
    tok = r.json()
    cred.update({"access_token": tok["access_token"], "expires_at": time.time() + tok.get("expires_in", 3600) - 60})
    db.ex("UPDATE connected_accounts SET credentials_enc=? WHERE id=?", (security.encrypt_json(cred), a["id"]))
    return cred["access_token"]


def upload(path: Path, title: str, description: str, tags: list[str], privacy: str = "private", progress=None,
           thumbnail: Path | None = None) -> str:
    tok = _token()
    body = {"snippet": {"title": title, "description": description, "tags": tags, "categoryId": "10"},
            "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False, "containsSyntheticMedia": True}}
    size = path.stat().st_size
    init = httpx.post("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
                      headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json; charset=UTF-8",
                               "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": str(size)},
                      content=json.dumps(body), timeout=60)
    init.raise_for_status()
    loc = init.headers["Location"]
    chunk = 8 * 1024 * 1024
    sent = 0
    with open(path, "rb") as f:
        while sent < size:
            data = f.read(chunk)
            end = sent + len(data) - 1
            r = httpx.put(loc, headers={"Authorization": f"Bearer {tok}", "Content-Range": f"bytes {sent}-{end}/{size}"},
                          content=data, timeout=600)
            if r.status_code in (200, 201):
                vid = r.json()["id"]
                if thumbnail and thumbnail.is_file():
                    httpx.post(f"https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId={vid}",
                               headers={"Authorization": f"Bearer {tok}", "Content-Type": "image/jpeg"},
                               content=thumbnail.read_bytes(), timeout=120)
                if progress:
                    progress(1.0)
                return f"https://www.youtube.com/watch?v={vid}"
            if r.status_code != 308:
                raise RuntimeError(f"YouTube upload failed: HTTP {r.status_code} {r.text[:300]}")
            rng = r.headers.get("Range")
            sent = int(rng.split("-")[1]) + 1 if rng else 0
            f.seek(sent)
            if progress:
                progress(sent / size)
    raise RuntimeError("YouTube upload ended without a video id")
