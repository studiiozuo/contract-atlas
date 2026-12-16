"""Local open-weight text-to-image on the worker's own CPU/GPU (free, no quotas).

Default model: IDKiro/sdxs-512-0.9 — one-step distilled Stable Diffusion, CreativeML
OpenRAIL++-M license (commercial use permitted subject to the license's use restrictions).
Runs on CPU in a few seconds per frame; on a CUDA GPU it is near-instant. Set
PIXELSPUN_LOCAL_MODEL to another diffusers repo (e.g. a FLUX.1-schnell or SDXL checkpoint on a
GPU worker) and PIXELSPUN_LOCAL_STEPS accordingly.

Images are rendered at the model's native resolution and upscaled with Lanczos to the
production plate size; the editor's camera moves hide most of the softness.
"""
from __future__ import annotations

import os
import threading

from PIL import Image

from .base import ImageRequest, Provider, ProviderInfo, ProviderUnavailable

MODEL = os.environ.get("PIXELSPUN_LOCAL_MODEL", "IDKiro/sdxs-512-0.9")
STEPS = int(os.environ.get("PIXELSPUN_LOCAL_STEPS", "1"))
_pipe = None
_lock = threading.Lock()


def _load():
    global _pipe
    if _pipe is None:
        os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
        import torch
        from diffusers import StableDiffusionPipeline
        dev = "cuda" if torch.cuda.is_available() else "cpu"
        dtype = torch.float16 if dev == "cuda" else torch.float32
        torch.set_num_threads(max(1, (os.cpu_count() or 2)))
        p = StableDiffusionPipeline.from_pretrained(MODEL, torch_dtype=dtype, safety_checker=None, requires_safety_checker=False)
        _pipe = p.to(dev)
        _pipe.set_progress_bar_config(disable=True)
    return _pipe


class LocalDiffusers(Provider):
    info = ProviderInfo(
        id="local_diffusers",
        name="Local diffusion on worker (open weights)",
        kind="image",
        models=f"{MODEL} ({STEPS}-step)",
        license="IDKiro/sdxs-512-0.9: CreativeML OpenRAIL++-M — commercial use allowed within the license's use restrictions",
        hardware="CPU works (≈2–6 s/image at 512px on 4 cores); any CUDA GPU is faster",
        priority=15,
    )

    def health(self) -> tuple[str, str]:
        try:
            import diffusers  # noqa: F401
            import torch  # noqa: F401
        except ImportError:
            return "unavailable", "pip install torch diffusers transformers (see requirements-gpu.txt)"
        try:
            from huggingface_hub import try_to_load_from_cache
            cached = try_to_load_from_cache(MODEL, "unet/diffusion_pytorch_model.safetensors")
            state = "weights cached" if isinstance(cached, str) else "weights download on first use (huggingface.co)"
        except Exception:  # noqa: BLE001
            state = "weights status unknown"
        import torch
        return "available", f"{MODEL} on {'CUDA ' + torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU'} · {state}"

    def generate_image(self, req: ImageRequest) -> dict:
        try:
            import torch
            pipe = _load()
        except Exception as e:  # noqa: BLE001
            raise ProviderUnavailable(f"local model unavailable: {e}") from e
        # native 16:9-ish size, multiple of 64
        w, h = (768, 448) if req.width >= req.height else (448, 768)
        with _lock:
            g = torch.Generator(device=pipe.device).manual_seed(int(req.seed) % (2**31))
            out = pipe(prompt=req.prompt[:900], negative_prompt=req.negative[:400] if STEPS > 1 else None,
                       num_inference_steps=STEPS, guidance_scale=0.0 if STEPS == 1 else 3.0,
                       width=w, height=h, generator=g).images[0]
        img = out.convert("RGB").resize((req.width, req.height), Image.LANCZOS)
        req.out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(req.out_path, quality=94)
        return {"width": req.width, "height": req.height, "model": MODEL}
