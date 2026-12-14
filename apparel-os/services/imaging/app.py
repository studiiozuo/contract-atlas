"""Graphic Tee AI — imaging service (FastAPI + Pillow).

Normalises externally produced artwork (e.g. a Higgsfield image, an illustrator's export) into a print file the
garment's print area accepts: RGBA, 8-bit, sRGB, 300 DPI, exact pixel canvas, transparent padding. It never
upscales: an undersized image stays undersized and the app's QC rejects it on resolution, so low-resolution art
cannot slip through as "print ready".

Endpoints
  GET  /health
  POST /inspect     multipart `file` → JSON report (size, mode, dpi, icc, transparency stats)
  POST /normalize   multipart `file` + form `width`, `height`, `dpi` (default 300), `anchor` (top|center)
                    → image/png with an `X-Normalize-Report` JSON header

Auth: when IMAGING_SERVICE_TOKEN is set, requests must send `Authorization: Bearer <token>`.
"""
from __future__ import annotations

import io
import json
import os
from typing import Annotated

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image, ImageCms

MAX_BYTES = 60 * 1024 * 1024
MAX_PIXELS = 12_000 * 12_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS

app = FastAPI(title="Graphic Tee AI imaging", version="1.0.0")


def require_token(authorization: Annotated[str | None, Header()] = None) -> None:
    expected = os.environ.get("IMAGING_SERVICE_TOKEN")
    if expected and authorization != f"Bearer {expected}":
        raise HTTPException(status_code=401, detail="Unauthorized")


async def read_image(file: UploadFile) -> tuple[Image.Image, bytes]:
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="File too large (60 MB max)")
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except Image.DecompressionBombError as e:
        raise HTTPException(status_code=400, detail=f"Image too large: {e}") from e
    except Exception as e:  # noqa: BLE001 - any decode failure is a bad upload
        raise HTTPException(status_code=400, detail=f"Not a readable image: {e}") from e
    return img, data


def alpha_report(img: Image.Image) -> dict:
    rgba = img.convert("RGBA")
    a = rgba.getchannel("A")
    hist = a.histogram()
    total = rgba.width * rgba.height
    transparent = hist[0]
    opaque = hist[255]
    w, h = rgba.size
    corners = [a.getpixel(p) for p in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]]
    return {
        "transparentPct": round(100 * transparent / total, 2),
        "opaquePct": round(100 * opaque / total, 2),
        "semiPct": round(100 * (total - transparent - opaque) / total, 2),
        "cornersOpaque": sum(1 for c in corners if c > 0),
        "bbox": a.getbbox(),
    }


def describe(img: Image.Image, data: bytes) -> dict:
    dpi = img.info.get("dpi")
    return {
        "format": img.format,
        "width": img.width,
        "height": img.height,
        "mode": img.mode,
        "dpi": [round(float(x), 1) for x in dpi] if dpi else None,
        "hasIcc": bool(img.info.get("icc_profile")),
        "bytes": len(data),
        "alpha": alpha_report(img),
    }


def to_srgb_rgba(img: Image.Image) -> tuple[Image.Image, str]:
    """Convert to RGBA in sRGB. Embedded ICC profiles are converted, not just dropped."""
    icc = img.info.get("icc_profile")
    note = "no embedded profile (assumed sRGB)"
    if img.mode in ("P", "LA", "L", "1", "I;16", "I", "F"):
        img = img.convert("RGBA")
    if icc:
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            dst = ImageCms.createProfile("sRGB")
            alpha = img.getchannel("A") if "A" in img.getbands() else None
            base = img.convert("CMYK" if img.mode == "CMYK" else "RGB")
            conv = ImageCms.profileToProfile(base, src, dst, outputMode="RGB")
            img = conv.convert("RGBA")
            if alpha is not None:
                img.putalpha(alpha)
            note = "converted from embedded ICC profile to sRGB"
        except Exception as e:  # noqa: BLE001
            note = f"ICC conversion failed ({e}); colours kept as-is"
            img = img.convert("RGBA")
    else:
        img = img.convert("RGBA")
    return img, note


def normalize_image(img: Image.Image, width: int, height: int, dpi: int = 300, anchor: str = "top") -> tuple[Image.Image, dict]:
    if width <= 0 or height <= 0 or width * height > MAX_PIXELS:
        raise ValueError("Invalid target size")
    original = img.size
    img, colour = to_srgb_rgba(img)
    bbox = img.getchannel("A").getbbox()
    if bbox:
        img = img.crop(bbox)  # trim transparent margins so the art fills the print area
    scale = min(width / img.width, height / img.height)
    upscale_needed = scale > 1
    if scale < 1:
        img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    x = (width - img.width) // 2
    y = 0 if anchor == "top" else (height - img.height) // 2
    canvas.alpha_composite(img, (x, y))
    report = {
        "originalSize": original,
        "artSize": img.size,
        "canvas": [width, height],
        "dpi": dpi,
        "colour": colour,
        "trimmed": bool(bbox) and bbox != (0, 0, *original),
        "upscaled": False,
        "undersized": upscale_needed,
        "effectiveDpi": round(dpi * min(1.0, scale) if not upscale_needed else dpi / scale, 1),
        "note": "Art is smaller than the print area and was NOT upscaled; QC will flag resolution." if upscale_needed else "Fits print area.",
    }
    return canvas, report


def encode_png(img: Image.Image, dpi: int) -> bytes:
    out = io.BytesIO()
    srgb = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
    img.save(out, format="PNG", dpi=(dpi, dpi), icc_profile=srgb, optimize=True)
    return out.getvalue()


@app.get("/health")
def health() -> dict:
    return {"ok": True, "pillow": Image.__version__}


@app.post("/inspect", dependencies=[Depends(require_token)])
async def inspect(file: UploadFile = File(...)) -> dict:
    img, data = await read_image(file)
    return describe(img, data)


@app.post("/normalize", dependencies=[Depends(require_token)])
async def normalize(
    file: UploadFile = File(...),
    width: int = Form(...),
    height: int = Form(...),
    dpi: int = Form(300),
    anchor: str = Form("top"),
) -> Response:
    img, _ = await read_image(file)
    try:
        canvas, report = normalize_image(img, width, height, dpi, anchor)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    return Response(content=encode_png(canvas, dpi), media_type="image/png", headers={"X-Normalize-Report": json.dumps(report)})
