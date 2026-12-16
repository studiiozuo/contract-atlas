"""Optional, independently deployable FastAPI service.

The WordPress theme works fully without it (the PHP fallback serves economics,
forms and content). When deployed and its URL is set in Zuo Universe → Settings,
the front end may send anonymous environment-view events here.

Public:   GET  /health, GET /economics, GET /workflows/critical-path
Limited:  POST /analytics/event       (rate limited per salted client hash)
Private:  GET  /analytics/summary     (Authorization: Bearer $ZUO_API_TOKEN)

No paid or third-party API is ever called from here.

    uvicorn zuo_services.api:app --host 127.0.0.1 --port 8090
"""
from __future__ import annotations

import hashlib
import hmac
import json
import threading
import time
from collections import Counter, defaultdict, deque
from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError

from . import __version__
from .config import Settings
from .economics import calculate
from .workflow import TASKS, critical_path_minutes

MAX_BODY = 2048


class RateLimiter:
    """Sliding-window limiter keyed by an opaque string. In-memory, per process."""

    def __init__(self, limit: int, window: float) -> None:
        self.limit, self.window = limit, window
        self.hits: dict[str, deque[float]] = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key: str, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        with self.lock:
            q = self.hits[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                return False
            q.append(now)
            return True


class Event(BaseModel):
    environment: str = Field(max_length=32, pattern=r"^[a-z]+$")
    tier: Literal["high", "medium", "low", "static"] = "medium"


def create_app(settings: Settings | None = None) -> FastAPI:
    s = settings or Settings.from_env()
    app = FastAPI(title="Zuo Universe services", version=__version__, docs_url="/docs", redoc_url=None)
    if s.allowed_origins:
        app.add_middleware(CORSMiddleware, allow_origins=s.allowed_origins, allow_methods=["GET", "POST"],
                           allow_headers=["Content-Type"], allow_credentials=False, max_age=600)
    limiter = RateLimiter(s.rate_limit, s.rate_window)
    write_lock = threading.Lock()
    events_file = s.data_dir / "events.jsonl"

    @app.middleware("http")
    async def headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers.setdefault("Cache-Control", "no-store")
        return response

    def client_key(request: Request) -> str:
        ip = request.client.host if request.client else "unknown"
        return hashlib.sha256(f"{s.hash_salt}|{ip}".encode()).hexdigest()[:16]

    def require_token(request: Request) -> None:
        if not s.api_token:
            raise HTTPException(503, "Private endpoints are disabled: ZUO_API_TOKEN is not set")
        given = request.headers.get("authorization", "")
        if not hmac.compare_digest(given.encode(), f"Bearer {s.api_token}".encode()):
            raise HTTPException(401, "Unauthorized", headers={"WWW-Authenticate": "Bearer"})

    @app.get("/health")
    def health() -> dict:
        return {"ok": True, "version": __version__}

    @app.get("/economics")
    def economics(
        duration: Annotated[float, Query(ge=0, le=7200)] = 90,
        hours: Annotated[float, Query(ge=0, le=1000)] = 1,
        cost: Annotated[float, Query(ge=0, le=1e7)] = 100,
        revenue: Annotated[float, Query(ge=0, le=1e7)] = 500,
        episodes: Annotated[int, Query(ge=1, le=1000)] = 12,
    ) -> JSONResponse:
        r = calculate(duration, hours, cost, revenue, episodes).as_dict()
        return JSONResponse({**r, "note": "Self-reported figures supplied by the founder."},
                            headers={"Cache-Control": "public, max-age=300"})

    @app.get("/workflows/critical-path")
    def critical_path() -> dict:
        return {"minutes": critical_path_minutes(TASKS), "sample": True}

    @app.post("/analytics/event", status_code=202)
    async def event(request: Request) -> dict:
        key = client_key(request)
        if not limiter.allow(key):
            raise HTTPException(429, "Too many events", headers={"Retry-After": str(s.rate_window)})
        body = await request.body()  # sendBeacon posts text/plain, so parse manually
        if len(body) > MAX_BODY:
            raise HTTPException(413, "Payload too large")
        try:
            ev = Event.model_validate(json.loads(body or b"{}"))
        except (ValueError, ValidationError):
            raise HTTPException(422, "Invalid event") from None
        if ev.environment not in s.environments:
            raise HTTPException(422, "Unknown environment")
        record = {"t": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:00Z"),  # hour precision only
                  "env": ev.environment, "tier": ev.tier}
        s.data_dir.mkdir(parents=True, exist_ok=True)
        with write_lock, events_file.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(record) + "\n")
        return {"accepted": True}

    @app.get("/analytics/summary", dependencies=[Depends(require_token)])
    def summary() -> dict:
        envs: Counter[str] = Counter()
        tiers: Counter[str] = Counter()
        if events_file.exists():
            for line in events_file.read_text(encoding="utf-8").splitlines():
                try:
                    r = json.loads(line)
                except ValueError:
                    continue
                envs[r.get("env", "?")] += 1
                tiers[r.get("tier", "?")] += 1
        return {"total": sum(envs.values()), "environments": dict(envs.most_common()), "tiers": dict(tiers)}

    return app


app = create_app()
