"""Shared HTTP client: polite User-Agent, per-host rate limiting, retries, small disk cache."""
from __future__ import annotations

import hashlib
import json
import threading
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional
from urllib.parse import urlparse

import httpx

from ..config import DATA_DIR, OFFLINE, USER_AGENT

CACHE_DIR = DATA_DIR / "http_cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

# Minimum seconds between requests per host. Conservative on purpose: these are free public services.
HOST_INTERVALS = {
    "gutendex.com": 1.0,
    "www.gutenberg.org": 1.0,       # small RDF/text files from the /cache/epub/ mirror path
    "archive.org": 1.0,
    "openlibrary.org": 1.0,       # Open Library asks for <= ~1 req/s from scripts without a contact
    "www.loc.gov": 3.0,           # loc.gov JSON API documents burst limits; be gentle
    "en.wikisource.org": 1.0,
    "catalog.hathitrust.org": 1.0,
    "www.googleapis.com": 1.0,
}


class ConnectorError(Exception):
    pass


class OfflineError(ConnectorError):
    pass


_locks: dict[str, threading.Lock] = {}
_last: dict[str, float] = {}
_glock = threading.Lock()


def _throttle(host: str) -> None:
    with _glock:
        lock = _locks.setdefault(host, threading.Lock())
    with lock:
        wait = HOST_INTERVALS.get(host, 1.0) - (time.monotonic() - _last.get(host, 0))
        if wait > 0:
            time.sleep(wait)
        _last[host] = time.monotonic()


def _cache_path(url: str):
    return CACHE_DIR / (hashlib.sha256(url.encode()).hexdigest()[:32] + ".json")


def http_get(url: str, *, params: Optional[dict] = None, as_json: bool = True, timeout: float = 30,
             cache_ttl: int = 86400, retries: int = 2, headers: Optional[dict] = None) -> Any:
    """GET with throttle + retry + cache. Raises ConnectorError on failure."""
    full = str(httpx.URL(url, params=params or {}))
    cp = _cache_path(full)
    if cache_ttl and cp.exists() and time.time() - cp.stat().st_mtime < cache_ttl:
        payload = json.loads(cp.read_text())
        return payload["body"]
    if OFFLINE:
        raise OfflineError(f"offline mode: {full}")
    host = urlparse(full).netloc
    last_err: Exception | None = None
    for attempt in range(retries + 1):
        _throttle(host)
        try:
            r = httpx.get(full, timeout=timeout, follow_redirects=True,
                          headers={"User-Agent": USER_AGENT, **(headers or {})})
            if r.status_code == 429 or r.status_code >= 500:
                last_err = ConnectorError(f"{host} returned HTTP {r.status_code}")
                time.sleep(2 * (attempt + 1))
                continue
            if r.status_code >= 400:
                raise ConnectorError(f"{host} returned HTTP {r.status_code}")
            body = r.json() if as_json else r.text
            if cache_ttl:
                cp.write_text(json.dumps({"url": full, "fetched_at": now_iso(), "body": body}))
            return body
        except (httpx.HTTPError, ValueError) as e:
            last_err = e
            time.sleep(1 + attempt)
    raise ConnectorError(f"GET {full} failed: {last_err}")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@dataclass
class Person:
    name: str
    birth_year: Optional[int] = None
    death_year: Optional[int] = None
    role: str = "author"   # author / translator / illustrator / editor / contributor


@dataclass
class Candidate:
    """A normalized discovery result from any source, before deduplication."""
    title: str
    source: str
    source_id: str
    url: str
    authors: list[Person] = field(default_factory=list)
    contributors: list[Person] = field(default_factory=list)
    language: Optional[str] = None
    subjects: list[str] = field(default_factory=list)
    categories: list[str] = field(default_factory=list)
    pub_year: Optional[int] = None
    pub_year_source: Optional[str] = None
    identifiers: dict = field(default_factory=dict)
    flags: dict = field(default_factory=dict)
    summary: Optional[str] = None
    summary_source: Optional[str] = None
    cover_url: Optional[str] = None
    metrics: dict = field(default_factory=dict)
    retrieved_at: str = field(default_factory=now_iso)

    @property
    def translators(self) -> list[Person]:
        return [c for c in self.contributors if c.role == "translator"]

    @property
    def illustrators(self) -> list[Person]:
        return [c for c in self.contributors if c.role == "illustrator"]


def metric(value: Any, source: str, url: str, note: str = "") -> dict:
    return {"value": value, "source": source, "url": url, "retrieved_at": now_iso(), "note": note}
