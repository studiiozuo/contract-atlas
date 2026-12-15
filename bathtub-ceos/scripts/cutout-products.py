#!/usr/bin/env python3
"""Remove the studio backdrop from product renders.

Reads  higgsfield/raw/mk-*.png      (AI-rendered product mockups, kept untouched)
Writes higgsfield/cutout/mk-*.png   (same canvas, transparent background)

Runs locally with rembg (open-source, free) so there is no per-image cost.
  pip install rembg onnxruntime
  python3 scripts/cutout-products.py           # only new/changed renders
  python3 scripts/cutout-products.py --force   # redo everything
The model (~180 MB) downloads once to ~/.rembg on first run.
"""
import sys, pathlib
import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes
from rembg import remove, new_session

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "higgsfield/raw", ROOT / "higgsfield/cutout"
OUT.mkdir(parents=True, exist_ok=True)
force = "--force" in sys.argv
session = new_session("isnet-general-use")

done = 0
for src in sorted(RAW.glob("mk-*.png")):
    dst = OUT / src.name
    if not force and dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
        continue
    rgb = Image.open(src).convert("RGB")
    cut = remove(rgb, session=session, post_process_mask=True)
    # Light print on dark fabric can be mistaken for backdrop and punched out.
    # None of these garments has a real see-through gap inside its outline,
    # so any fully enclosed hole is filled back in from the original render.
    a = np.asarray(cut.getchannel("A")).copy()
    solid = a > 128
    holes = binary_fill_holes(solid) & ~solid
    if holes.any():
        a[holes] = 255
        print(f"  filled {int(holes.sum())} px of enclosed holes")
    cut = rgb.copy(); cut.putalpha(Image.fromarray(a))
    cut.save(dst, optimize=True)
    done += 1
    print("cut", src.name)
print(f"{done} cut-outs written → {OUT.relative_to(ROOT)}")
