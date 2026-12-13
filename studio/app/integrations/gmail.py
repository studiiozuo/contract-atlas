"""Gmail API (OAuth refresh-token flow) for sending founder-approved outreach.

Uses https://gmail.googleapis.com/gmail/v1/users/me/messages/send with scope
gmail.send. Every message carries List-Unsubscribe headers (RFC 8058 one-click).
"""
from __future__ import annotations

import base64
from email.message import EmailMessage
from email.utils import formataddr, make_msgid

import httpx

from ..config import get_settings

TOKEN_URL = "https://oauth2.googleapis.com/token"
SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
DRAFT_URL = "https://gmail.googleapis.com/gmail/v1/users/me/drafts"


class GmailUnavailable(RuntimeError):
    pass


def available() -> bool:
    s = get_settings()
    return bool(s.gmail_client_id and s.gmail_client_secret and s.gmail_refresh_token and s.gmail_sender)


def _token(client: httpx.Client) -> str:
    s = get_settings()
    r = client.post(TOKEN_URL, data={
        "client_id": s.gmail_client_id, "client_secret": s.gmail_client_secret,
        "refresh_token": s.gmail_refresh_token, "grant_type": "refresh_token"})
    if r.status_code >= 400:
        raise RuntimeError(f"Gmail token refresh failed: {r.status_code}")
    return r.json()["access_token"]


def build_message(to: str, subject: str, body_text: str, unsubscribe_url: str) -> EmailMessage:
    s = get_settings()
    msg = EmailMessage()
    msg["To"] = to
    msg["From"] = formataddr((s.studio_name, s.gmail_sender or s.founder_email))
    msg["Subject"] = subject
    msg["Message-ID"] = make_msgid()
    msg["List-Unsubscribe"] = f"<{unsubscribe_url}>"
    msg["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"
    msg.set_content(body_text)
    return msg


def _raw(msg: EmailMessage) -> str:
    return base64.urlsafe_b64encode(msg.as_bytes()).decode()


def send(msg: EmailMessage) -> dict:
    if not available():
        raise GmailUnavailable("Gmail is not configured (GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER).")
    with httpx.Client(timeout=get_settings().outbound_http_timeout) as c:
        r = c.post(SEND_URL, json={"raw": _raw(msg)}, headers={"Authorization": f"Bearer {_token(c)}"})
        if r.status_code >= 400:
            raise RuntimeError(f"Gmail send failed: {r.status_code} {r.text[:200]}")
        return r.json()


def create_draft(msg: EmailMessage) -> dict:
    if not available():
        raise GmailUnavailable("Gmail is not configured.")
    with httpx.Client(timeout=get_settings().outbound_http_timeout) as c:
        r = c.post(DRAFT_URL, json={"message": {"raw": _raw(msg)}}, headers={"Authorization": f"Bearer {_token(c)}"})
        if r.status_code >= 400:
            raise RuntimeError(f"Gmail draft failed: {r.status_code} {r.text[:200]}")
        return r.json()
