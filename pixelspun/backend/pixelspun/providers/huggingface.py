"""Hugging Face Inference Providers (hf-inference) — FLUX.1-schnell text-to-image.

Free tier = small monthly credit allowance tied to an HF token. Because exceeding it
can bill a payment method attached to the HF account, this provider is DISABLED by
default and any 402 response is treated as PaymentRequired (never retried).
Requires HF_TOKEN and network access to router.huggingface.co.
"""
from __future__ import annotations

import httpx

from .. import config
from .base import ImageRequest, PaymentRequired, Provider, ProviderInfo, ProviderUnavailable

URL = "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell"


class HuggingFace(Provider):
    info = ProviderInfo(
        id="huggingface",
        name="Hugging Face Inference (FLUX.1-schnell)",
        kind="image",
        models="black-forest-labs/FLUX.1-schnell",
        license="Apache-2.0 model weights; HF usage policy applies",
        hardware="Hosted",
        daily_limit=50,
        priority=20,
        enabled_default=False,
    )

    def health(self) -> tuple[str, str]:
        if not config.HF_TOKEN:
            return "needs_auth", "Set HF_TOKEN (free account) and allow router.huggingface.co"
        try:
            r = httpx.get("https://huggingface.co/api/whoami-v2", headers={"Authorization": f"Bearer {config.HF_TOKEN}"}, timeout=10)
            return ("available", "Token valid") if r.status_code == 200 else ("needs_auth", f"whoami HTTP {r.status_code}")
        except httpx.HTTPError as e:
            return "unavailable", str(e)

    def generate_image(self, req: ImageRequest) -> dict:
        try:
            r = httpx.post(URL, headers={"Authorization": f"Bearer {config.HF_TOKEN}"},
                           json={"inputs": req.prompt, "parameters": {"width": req.width, "height": req.height, "seed": req.seed,
                                                                       "negative_prompt": req.negative}}, timeout=180)
        except httpx.HTTPError as e:
            raise ProviderUnavailable(str(e)) from e
        if r.status_code == 402:
            raise PaymentRequired("Hugging Face free credits exhausted (402)")
        if r.status_code != 200:
            raise ProviderUnavailable(f"HF HTTP {r.status_code}: {r.text[:200]}")
        req.out_path.parent.mkdir(parents=True, exist_ok=True)
        req.out_path.write_bytes(r.content)
        return {"width": req.width, "height": req.height, "model": "FLUX.1-schnell"}
