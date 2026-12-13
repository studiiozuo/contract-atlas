"""Authentication & authorisation.

* Founder / assistant: password login → HMAC-signed, expiring session cookie
  (HttpOnly, SameSite=Strict, Secure in production). Roles:
    founder   — everything, including approvals, refunds, budgets, catalog, sending.
    assistant — read everything and run drafting agents; cannot approve, send, refund or change money settings.
* Cron: `Authorization: Bearer $CRON_SECRET`.
* Customers: per-project portal token (random, stored hashed).
* Signed links (unsubscribe, previews): HMAC over the payload with AUTH_SECRET.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time

from fastapi import Depends, HTTPException, Request

from .config import get_settings

COOKIE = "studio_session"
SESSION_TTL = 12 * 3600


def _secret() -> bytes:
    s = get_settings()
    if s.auth_secret:
        return s.auth_secret.encode()
    if s.is_production:
        raise RuntimeError("AUTH_SECRET is required in production")
    return b"dev-only-insecure-secret-change-me"


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def sign(payload: dict) -> str:
    body = _b64(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode())
    mac = _b64(hmac.new(_secret(), body.encode(), hashlib.sha256).digest())
    return f"{body}.{mac}"


def unsign(token: str) -> dict | None:
    try:
        body, mac = token.split(".", 1)
    except ValueError:
        return None
    expected = _b64(hmac.new(_secret(), body.encode(), hashlib.sha256).digest())
    if not hmac.compare_digest(mac, expected):
        return None
    try:
        data = json.loads(_unb64(body))
    except ValueError:
        return None
    if data.get("exp") and data["exp"] < time.time():
        return None
    return data


def check_password(password: str) -> str | None:
    s = get_settings()
    if s.founder_password and hmac.compare_digest(password.encode(), s.founder_password.encode()):
        return "founder"
    if s.assistant_password and hmac.compare_digest(password.encode(), s.assistant_password.encode()):
        return "assistant"
    return None


def session_token(role: str) -> str:
    return sign({"role": role, "exp": int(time.time()) + SESSION_TTL, "n": secrets.token_hex(4)})


def current_role(request: Request) -> str | None:
    s = get_settings()
    if not s.founder_password and not s.is_production:
        return "founder"  # local development with no password configured
    tok = request.cookies.get(COOKIE)
    data = unsign(tok) if tok else None
    return data.get("role") if data else None


def require_user(request: Request) -> str:
    role = current_role(request)
    if not role:
        raise HTTPException(401, "Sign in required")
    return role


def require_founder(role: str = Depends(require_user)) -> str:
    if role != "founder":
        raise HTTPException(403, "Founder approval required for this action")
    return role


def require_cron(request: Request) -> None:
    s = get_settings()
    auth = request.headers.get("authorization", "")
    if not s.cron_secret or not hmac.compare_digest(auth.encode(), f"Bearer {s.cron_secret}".encode()):
        raise HTTPException(401, "Invalid cron credentials")


def require_plugin(request: Request) -> None:
    """Calls from the WordPress plugin (server-to-server) carry X-Studio-Key."""
    s = get_settings()
    key = request.headers.get("x-studio-key", "")
    if not s.wp_plugin_secret or not hmac.compare_digest(key.encode(), s.wp_plugin_secret.encode()):
        raise HTTPException(401, "Invalid plugin key")


def new_portal_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(24)
    return raw, hash_token(raw)


def hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()
