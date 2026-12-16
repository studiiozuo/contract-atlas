"""API-token auth, HMAC-signed media/SSE URLs, encrypted credential storage."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from urllib.parse import quote

from cryptography.fernet import Fernet

from . import config


def check_api_token(header: str | None) -> bool:
    if not config.API_TOKEN:
        return False
    if not header or not header.startswith("Bearer "):
        return False
    return hmac.compare_digest(header[7:].strip(), config.API_TOKEN)


def _sig(msg: str) -> str:
    return hmac.new(config.secret_key(), msg.encode(), hashlib.sha256).hexdigest()


def sign(resource: str, ttl: int = 3600) -> dict:
    exp = int(time.time()) + ttl
    return {"exp": exp, "sig": _sig(f"{resource}|{exp}")}


def verify(resource: str, exp: int | str, sig: str) -> bool:
    try:
        exp_i = int(exp)
    except (TypeError, ValueError):
        return False
    if exp_i < time.time():
        return False
    return hmac.compare_digest(_sig(f"{resource}|{exp_i}"), sig or "")


def media_url(rel_path: str, ttl: int = 6 * 3600) -> str:
    """Signed, expiring URL for a file under DATA_DIR."""
    s = sign("media:" + rel_path, ttl)
    return f"{config.PUBLIC_BASE_URL}/media/{quote(rel_path)}?exp={s['exp']}&sig={s['sig']}"


def _fernet() -> Fernet:
    key = base64.urlsafe_b64encode(hashlib.sha256(b"pixelspun-cred|" + config.secret_key()).digest())
    return Fernet(key)


def encrypt_json(data: dict) -> str:
    return _fernet().encrypt(json.dumps(data).encode()).decode()


def decrypt_json(token: str | None) -> dict:
    if not token:
        return {}
    return json.loads(_fernet().decrypt(token.encode()))
