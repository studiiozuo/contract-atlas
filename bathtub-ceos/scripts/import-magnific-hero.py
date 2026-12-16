#!/usr/bin/env python3
"""Bring a Magnific-enhanced bubble bath hero back into the site.

Magnific is run by hand (no Magnific connection is available to the build). Hand-off:
  1. python3 scripts/build-hero-bubble.py      -> higgsfield/raw/bubble-render.png (cut-out)
     and higgsfield/raw/bubble-for-magnific.png (same image on a flat #F2F2ED background)
  2. Upscale bubble-for-magnific.png in Magnific (settings: docs/hero-magnific.md)
  3. python3 scripts/import-magnific-hero.py path/to/magnific-result.png

The enhanced image is scaled back onto the render's frame and cut out with the render's own
alpha, so the edges, the phone position (and so the module anchor) stay exactly the same.
"""
import sys, pathlib
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "preview/assets/img"
if len(sys.argv) != 2: sys.exit("usage: import-magnific-hero.py <magnific-result.png>")
ref = Image.open(ROOT / "higgsfield/raw/bubble-render.png").convert("RGBA")
enh = Image.open(sys.argv[1]).convert("RGB")
r_ref, r_enh = ref.width / ref.height, enh.width / enh.height
if abs(r_ref - r_enh) > 0.01:
    sys.exit(f"aspect ratio changed ({r_enh:.4f} vs {r_ref:.4f}): export Magnific without cropping")
# keep the extra detail: work at the enhanced size (capped), with the alpha scaled up to match
w = min(enh.width, 2800); h = round(w / r_ref)
enh = enh.resize((w, h), Image.LANCZOS)
alpha = ref.getchannel("A").resize((w, h), Image.LANCZOS)
out = enh.convert("RGBA"); out.putalpha(alpha)
for size in (640, 960, 1400):
    r = out.resize((size, round(h * size / w)), Image.LANCZOS)
    r.save(OUT / f"hero-bath-{size}.webp", "WEBP", quality=84, method=6)
    r.save(OUT / f"hero-bath-{size}.avif", "AVIF", quality=62)
print("imported Magnific result into hero-bath-{640,960,1400}.{avif,webp}")
