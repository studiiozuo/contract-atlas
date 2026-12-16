"""Pollinations.ai — keyless image generation (free tier).

Verified behaviour of the anonymous tier (Dec 2026):
  * GET /models lists the models served anonymously (observed: ["sana"]).
  * Free limit: 1 image every 45 s per network. Exceeding it returns HTTP 402 with
    error.code == "FREE_LIMIT" and a "Retry after Ns" hint. That is a RATE LIMIT, not a
    charge: we wait and retry. Any other 402 is treated as a payment demand and refused.
  * An API key lifts the limit — that is a paid/registered tier and is NOT used.
"""
from __future__ import annotations

import io
import re
import threading
import time
from urllib.parse import quote

import httpx
from PIL import Image

from .base import ImageRequest, PaymentRequired, Provider, ProviderInfo, ProviderUnavailable

BASE = "https://image.pollinations.ai"
_lock = threading.Lock()
_last = [0.0]
MIN_INTERVAL = 46.0
_models_cache: dict = {"t": 0.0, "models": []}


def served_models() -> list[str]:
    if time.time() - _models_cache["t"] < 600 and _models_cache["models"]:
        return _models_cache["models"]
    r = httpx.get(f"{BASE}/models", timeout=20)
    r.raise_for_status()
    _models_cache.update(t=time.time(), models=list(r.json()))
    return _models_cache["models"]


class RateLimited(ProviderUnavailable):
    def __init__(self, msg: str, retry_after: float):
        super().__init__(msg)
        self.retry_after = retry_after


class Pollinations(Provider):
    info = ProviderInfo(
        id="pollinations",
        name="Pollinations.ai (keyless free tier)",
        kind="image",
        models="Served anonymously: see /models (observed 'sana')",
        license="REVIEW BEFORE COMMERCIAL RELEASE: anonymous tier serves NVIDIA Sana, whose weights license may restrict "
                "commercial use; Pollinations service terms also apply.",
        hardware="Hosted — free limit 1 image / 45 s per network",
        cost_per_request_usd=0.0,
        daily_limit=1500,
        priority=10,
    )

    def health(self) -> tuple[str, str]:
        """Does NOT generate an image (that would spend the free quota)."""
        try:
            models = served_models()
            if not models:
                return "unavailable", "No models served anonymously"
            wait = max(0.0, MIN_INTERVAL - (time.time() - _last[0]))
            return "available", f"Serving {', '.join(models)} · free limit 1 image/45 s" + (f" · next slot in {wait:.0f}s" if wait else "")
        except httpx.HTTPError as e:
            return "unavailable", f"{type(e).__name__}: {e}"

    def generate_image(self, req: ImageRequest) -> dict:
        models = served_models()
        model = models[0]
        prompt = req.prompt
        if req.negative:
            prompt += f" | avoid: {req.negative}"
        url = (f"{BASE}/prompt/{quote(prompt[:1500])}?width={req.width}&height={req.height}"
               f"&seed={req.seed}&model={model}&nologo=true&private=true")
        with _lock:
            wait = MIN_INTERVAL - (time.time() - _last[0])
            if wait > 0:
                time.sleep(wait)
            try:
                r = httpx.get(url, timeout=240, follow_redirects=True)
            finally:
                _last[0] = time.time()
        if r.status_code == 402:
            try:
                err = r.json().get("error", {})
            except ValueError:
                err = {}
            if err.get("code") == "FREE_LIMIT":
                m = re.search(r"Retry after (\d+)s", err.get("message", ""))
                raise RateLimited(f"Pollinations free limit: {err.get('message', '')[:120]}", float(m.group(1)) + 2 if m else MIN_INTERVAL)
            raise PaymentRequired(f"Pollinations requested payment: {r.text[:200]}")
        if r.status_code in (429, 502, 503, 504, 530):
            raise RateLimited(f"Pollinations HTTP {r.status_code}", MIN_INTERVAL)
        if r.status_code != 200 or not r.headers.get("content-type", "").startswith("image"):
            raise ProviderUnavailable(f"Pollinations HTTP {r.status_code}: {r.text[:200]}")
        img = Image.open(io.BytesIO(r.content)).convert("RGB")
        req.out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(req.out_path, quality=94)
        return {"width": img.width, "height": img.height, "model": model}
