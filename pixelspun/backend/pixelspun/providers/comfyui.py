"""ComfyUI adapter (self-hosted, free) — for a GPU worker running SD/SDXL/FLUX-schnell.

Uses ComfyUI's documented HTTP API: POST /prompt, GET /history/{id}, GET /view.
Disabled until PIXELSPUN_COMFYUI_URL points to a reachable instance.
Set PIXELSPUN_COMFYUI_CKPT to the checkpoint filename installed on that worker.
"""
from __future__ import annotations

import os
import time
import uuid

import httpx

from .. import config
from .base import ImageRequest, Provider, ProviderInfo, ProviderUnavailable


def _workflow(req: ImageRequest, ckpt: str) -> dict:
    return {
        "3": {"class_type": "KSampler", "inputs": {"seed": req.seed, "steps": int(os.environ.get("PIXELSPUN_COMFYUI_STEPS", "6")),
              "cfg": float(os.environ.get("PIXELSPUN_COMFYUI_CFG", "1.5")), "sampler_name": "euler", "scheduler": "simple",
              "denoise": 1, "model": ["4", 0], "positive": ["6", 0], "negative": ["7", 0], "latent_image": ["5", 0]}},
        "4": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": ckpt}},
        "5": {"class_type": "EmptyLatentImage", "inputs": {"width": req.width, "height": req.height, "batch_size": 1}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": req.prompt, "clip": ["4", 1]}},
        "7": {"class_type": "CLIPTextEncode", "inputs": {"text": req.negative, "clip": ["4", 1]}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["3", 0], "vae": ["4", 2]}},
        "9": {"class_type": "SaveImage", "inputs": {"filename_prefix": "pixelspun", "images": ["8", 0]}},
    }


class ComfyUI(Provider):
    info = ProviderInfo(
        id="comfyui",
        name="ComfyUI (self-hosted GPU worker)",
        kind="image",
        models="Any installed checkpoint (FLUX.1-schnell Apache-2.0 recommended; SDXL OpenRAIL++)",
        license="Depends on the checkpoint you install — FLUX.1-dev is NON-commercial; prefer FLUX.1-schnell/SDXL",
        hardware="NVIDIA GPU ≥ 8 GB VRAM (12–24 GB for FLUX / Wan / LTX-Video)",
        priority=5,
    )

    def health(self) -> tuple[str, str]:
        if not config.COMFYUI_URL:
            return "unavailable", "PIXELSPUN_COMFYUI_URL not configured (no GPU worker attached)"
        try:
            r = httpx.get(config.COMFYUI_URL + "/system_stats", timeout=10)
            r.raise_for_status()
            dev = (r.json().get("devices") or [{}])[0]
            return "available", f"{dev.get('name', 'device')} VRAM free {dev.get('vram_free', 0) // 2**20} MiB"
        except Exception as e:  # noqa: BLE001
            return "unavailable", f"{type(e).__name__}: {e}"

    def generate_image(self, req: ImageRequest) -> dict:
        ckpt = os.environ.get("PIXELSPUN_COMFYUI_CKPT", "flux1-schnell-fp8.safetensors")
        base = config.COMFYUI_URL
        try:
            r = httpx.post(base + "/prompt", json={"prompt": _workflow(req, ckpt), "client_id": str(uuid.uuid4())}, timeout=30)
            r.raise_for_status()
            pid = r.json()["prompt_id"]
            for _ in range(600):
                h = httpx.get(f"{base}/history/{pid}", timeout=10).json()
                if pid in h:
                    imgs = h[pid]["outputs"]["9"]["images"]
                    im = imgs[0]
                    data = httpx.get(base + "/view", params={"filename": im["filename"], "subfolder": im["subfolder"], "type": im["type"]}, timeout=60)
                    req.out_path.parent.mkdir(parents=True, exist_ok=True)
                    req.out_path.write_bytes(data.content)
                    return {"width": req.width, "height": req.height, "model": ckpt}
                time.sleep(1)
        except httpx.HTTPError as e:
            raise ProviderUnavailable(str(e)) from e
        raise ProviderUnavailable("ComfyUI job timed out")
