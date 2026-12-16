#!/usr/bin/env python3
"""Extract the PER7ECTION '7L' circle emblem from the brand's own black hoodie back packshot.
White print on black fabric -> luminance becomes an alpha mask, so the mark is reproduced
exactly as printed (no redrawing). Output: app/assets/brand/emblem.png (white, transparent)."""
import pathlib
import numpy as np
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]
src = ROOT / "backup" / (ROOT / "backup/LATEST").read_text().strip() / "originals/per7ection-v2-hoodie-black/01.png"
_rgba = Image.open(src).convert("RGBA"); _bg = Image.new("RGBA", _rgba.size, "white"); _bg.alpha_composite(_rgba)
im = np.asarray(_bg.convert("L"), np.float32)
h, w = im.shape
# 1) mark studio-white background: flood-fill from the border on a binary image
from PIL import ImageDraw
binimg = Image.fromarray(((im > 200) * 255).astype(np.uint8)).copy()  # copy: fromarray may wrap read-only memory
for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
    if binimg.getpixel(seed) == 255:
        ImageDraw.floodfill(binimg, seed, 128)
print_px = np.asarray(binimg) == 255          # white pixels NOT connected to the backdrop = print
# 2) emblem lives in the centre band of the back (excludes hood asterisk + sleeve stripes)
y0, y1, x0, x1 = int(h * .30), int(h * .70), int(w * .28), int(w * .72)
ys, xs = np.where(print_px[y0:y1, x0:x1])
top, bottom = y0 + ys.min(), y0 + ys.max()
left, right = x0 + xs.min(), x0 + xs.max()
pad = 6
crop = im[top - pad:bottom + pad, left - pad:right + pad]
from PIL import ImageFilter
keep = Image.fromarray((print_px[top - pad:bottom + pad, left - pad:right + pad] * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
alpha = np.clip((crop - 60) / (200 - 60), 0, 1) * (np.asarray(keep) > 0)  # drop backdrop white
out = np.zeros((*crop.shape, 4), np.uint8); out[..., :3] = 255; out[..., 3] = (alpha * 255).astype(np.uint8)
d = ROOT / "app/assets/brand"; d.mkdir(parents=True, exist_ok=True)
Image.fromarray(out).save(d / "emblem.png")
Image.fromarray(out).resize((512, 512), Image.LANCZOS).save(d / "emblem-512.png")
print("emblem", crop.shape, "->", d / "emblem.png")

# 3) official wordmark logo: the exact file the live Shopify theme serves (found in the backed-up
#    homepage HTML), downloaded unchanged. curl honours the sandbox proxy; urllib may not.
import re, subprocess
home = (src.parents[2] / "pages/index.html").read_text(errors="ignore")
m = re.search(r'//www\.per7ection\.us/cdn/shop/t/\d+/assets/liv-mark-white\.png\?v=\d+', home)
dest = ROOT / "app/assets/brand/mark-white.png"
if m and not dest.exists():
    subprocess.run(["curl", "-sSfL", "-A", "Mozilla/5.0", "-o", str(dest), "https:" + m.group(0)], check=True)
print("logo:", dest.relative_to(ROOT), "ok" if dest.exists() else "MISSING (logo URL not found in backup)")
