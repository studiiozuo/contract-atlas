"""Responsive image derivatives: WebP + AVIF at several widths, EXIF/GPS stripped.

    python -m zuo_services.images in/poster.png --out ../theme/zuo-universe/assets/img --widths 640 1280 1920
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image, ImageOps, features

DEFAULT_WIDTHS = (480, 960, 1600)


def formats() -> list[str]:
    out = ["webp"]
    if features.check("avif"):
        out.append("avif")
    return out


def derive(src: Path, out_dir: Path, widths: tuple[int, ...] = DEFAULT_WIDTHS, quality: int = 78) -> list[dict]:
    """Write ``{stem}-{w}.{fmt}`` files. Never upscales. Metadata is dropped."""
    out_dir.mkdir(parents=True, exist_ok=True)
    results = []
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)  # bake orientation, then discard EXIF (incl. GPS)
        has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
        im = im.convert("RGBA" if has_alpha else "RGB")
        for w in sorted({min(w, im.width) for w in widths}):
            h = round(im.height * w / im.width)
            frame = im.resize((w, h), Image.Resampling.LANCZOS) if w != im.width else im.copy()
            for fmt in formats():
                path = out_dir / f"{src.stem}-{w}.{fmt}"
                kwargs = {"quality": quality}
                if fmt == "webp":
                    kwargs["method"] = 6
                frame.save(path, fmt.upper(), **kwargs)
                results.append({"file": path.name, "format": fmt, "width": w, "height": h, "bytes": path.stat().st_size})
    return results


def srcset(results: list[dict], fmt: str, base_url: str) -> str:
    return ", ".join(f"{base_url.rstrip('/')}/{r['file']} {r['width']}w" for r in results if r["format"] == fmt)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("src", type=Path, nargs="+")
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--widths", type=int, nargs="+", default=list(DEFAULT_WIDTHS))
    ap.add_argument("--quality", type=int, default=78)
    a = ap.parse_args(argv)
    for s in a.src:
        print(json.dumps({"source": str(s), "derivatives": derive(s, a.out, tuple(a.widths), a.quality)}, indent=2))


if __name__ == "__main__":
    main()
