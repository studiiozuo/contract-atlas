#!/usr/bin/env python3
"""Build the over-the-shoulder POV frame for the Season 1 player.

Input: an AI-generated photo (vidIQ image generation) of a CEO in a bubble bath, seen from
behind the shoulder, holding a phone sideways whose screen is flat chroma-key green.

1. Optional 2x upscale with Real-ESRGAN (open source, github.com/xinntao/Real-ESRGAN) when
   `realesrgan-ncnn-vulkan` or the Python package is installed; otherwise Lanczos. This is the
   free stand-in for Magnific, which is not connected here.
2. Finds the green screen: chroma mask -> largest blob -> convex hull -> 4 corners.
3. Paints the screen dark (it sits under the live player) and despills green fringes.
4. Exports img/pov-tub-{960,1600}.{webp,avif} and writes img/pov-tub.json with the corner
   points as percentages, which the CSS turns into a matrix3d so the live player lies
   exactly on the phone in the photo.

numpy, Pillow, scipy. Run:  python3 scripts/build-pov-player.py path/to/photo.png
"""
import json, pathlib, shutil, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parent.parent
IMG = ROOT / "preview/assets/img"
src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "higgsfield/raw/pov-tub.png")
im = Image.open(src).convert("RGB")

# 1. upscale (Real-ESRGAN if available)
up = None
CACHE = src.with_name("." + src.stem + ".esrgan.png")
WTS = pathlib.Path.home() / ".sr/RealESRGAN_x4plus.pth"   # github.com/xinntao/Real-ESRGAN releases (BSD-3)
if CACHE.exists():
    up = Image.open(CACHE).convert("RGB"); print("Real-ESRGAN result from cache")
elif WTS.exists():
    try:
        import torch
        from spandrel import ModelLoader
        torch.set_num_threads(4)
        net = ModelLoader().load_from_file(WTS).eval()
        x = torch.from_numpy(np.asarray(im, np.float32) / 255).permute(2, 0, 1)[None]
        h, w = im.height, im.width; T, P, S = 256, 16, 4
        y4 = torch.zeros(1, 3, h * S, w * S)
        with torch.no_grad():
            for ty in range(0, h, T):
                for tx in range(0, w, T):
                    y0, x0 = max(0, ty - P), max(0, tx - P); y1, x1 = min(h, ty + T + P), min(w, tx + T + P)
                    o = net(x[:, :, y0:y1, x0:x1])
                    oy, ox = (ty - y0) * S, (tx - x0) * S
                    th, tw = min(T, h - ty) * S, min(T, w - tx) * S
                    y4[:, :, ty * S:ty * S + th, tx * S:tx * S + tw] = o[:, :, oy:oy + th, ox:ox + tw]
        big = Image.fromarray((y4[0].permute(1, 2, 0).clamp(0, 1).numpy() * 255 + .5).astype(np.uint8))
        esr = big.resize((w * 2, h * 2), Image.LANCZOS)
        plain = im.resize((w * 2, h * 2), Image.LANCZOS)
        up = Image.blend(plain, esr, 0.7)                     # keep it photographic, not painted
        up.save(CACHE); print("upscaled 2x with Real-ESRGAN x4plus (70% blend)")
    except Exception as e:
        print("Real-ESRGAN failed:", str(e)[:120])
if up is None:
    up = im.resize((im.width * 2, im.height * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    print("upscaled with Lanczos + unsharp mask")
im = up
a = np.asarray(im).astype(np.float32)
H, W = a.shape[:2]
R, G, B = a[..., 0], a[..., 1], a[..., 2]

# 2. green screen -> corners
mask = (G > 120) & (G > R * 1.45) & (G > B * 1.45)
mask = ndimage.binary_opening(mask, iterations=2)
lab, n = ndimage.label(mask)
if not n:
    sys.exit("no green screen found")
sizes = ndimage.sum(mask, lab, range(1, n + 1))
blob = lab == (1 + int(np.argmax(sizes)))
blob = ndimage.binary_fill_holes(ndimage.binary_closing(blob, iterations=4))
ys, xs = np.nonzero(blob)
pts = np.stack([xs, ys], 1).astype(float)
# corners = extreme points along the diagonals (robust for a near-rectangular quad)
s, d = pts.sum(1), pts[:, 0] - pts[:, 1]
tl, br = pts[np.argmin(s)], pts[np.argmax(s)]
tr, bl = pts[np.argmax(d)], pts[np.argmin(d)]
quad = [tl, tr, br, bl]
print("screen corners px:", [tuple(map(int, q)) for q in quad], "coverage", round(blob.mean() * 100, 2), "%")

# 3. paint the screen near-black, despill fringes
grow = ndimage.binary_dilation(blob, iterations=3)
out = a.copy()
out[grow] = [8, 9, 11]
ring = ndimage.binary_dilation(grow, iterations=6) & ~grow
spill = ring & (G > np.maximum(R, B))
out[..., 1][spill] = np.maximum(R, B)[spill]
img = Image.fromarray(out.clip(0, 255).astype(np.uint8))

# 4. export
for w in (960, 1600, 2400):
    r = img.resize((w, round(H * w / W)), Image.LANCZOS)
    r.save(IMG / f"pov-tub-{w}.webp", "WEBP", quality=82, method=6)
    try:
        r.save(IMG / f"pov-tub-{w}.avif", "AVIF", quality=58)
    except Exception as e:
        print("avif skipped:", e)
meta = {"w": W, "h": H, "corners_pct": [[round(q[0] / W * 100, 3), round(q[1] / H * 100, 3)] for q in quad],
        "source": "AI-generated (vidIQ image generation), upscaled locally"}
(IMG / "pov-tub.json").write_text(json.dumps(meta, indent=2))
print(json.dumps(meta))
