#!/usr/bin/env python3
"""Hero: a real person's wet hands rising out of the bubble bath, holding the phone sideways.

Free and local. Source: the in-water POV photo (higgsfield/raw/pov-tub-water.jpg, AI-generated with
vidIQ, its screen a chroma-green card). Steps:
  1. crop the forearms + phone
  2. cut them out: rembg's human model (u2net_human_seg, open source, runs locally) finds the
     hands, a skin-colour test grows them to the forearms, the phone frame is found around the screen
  3. find the green screen's four corners; make the screen itself transparent so the live
     player shows through, with the fingers and thumbs over it
  4. de-spill green from the edges, soften the forearms into the foam at the bottom
  5. export preview/assets/img/hero-hands-<w>.webp + hero-hands.json (screen corners in %)
Run   python3 scripts/build-hero-hands.py
"""
import json, pathlib
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "higgsfield/raw/pov-tub-water.jpg"
OUT = ROOT / "preview/assets/img"
CACHE = ROOT / "higgsfield/raw/.hands-human.png"
BOX = (660, 310, 1660, 1030)                      # crop in source px (2048 x 1152)

im = Image.open(SRC).convert("RGB").crop(BOX)
rgb = np.asarray(im).astype(np.float32)
H, W = rgb.shape[:2]
r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]

# -- green screen ------------------------------------------------------------------------------
green = (g > 150) & (g > r * 1.35) & (g > b * 1.35)
lab, n = ndi.label(green)
big = max(range(1, n + 1), key=lambda i: (lab == i).sum())
scr = ndi.binary_fill_holes(lab == big)
ys, xs = np.nonzero(scr)
pts = np.stack([xs, ys], 1).astype(np.float32)
s, d = pts.sum(1), pts[:, 0] - pts[:, 1]
tl, br = pts[s.argmin()], pts[s.argmax()]
tr, bl = pts[d.argmax()], pts[d.argmin()]
corners = [tl, tr, br, bl]

# -- person cut-out ----------------------------------------------------------------------------
# rembg's human model finds the hands; a skin test (YCbCr) grows them out to the forearms. Only skin
# that connects to the hands is kept, so the gold faucet and the warm tub rim stay out.
if CACHE.exists():
    hum = np.asarray(Image.open(CACHE).convert("L")).astype(np.float32) / 255
else:
    from rembg import remove, new_session
    hum = np.asarray(remove(im, session=new_session("u2net_human_seg"), only_mask=True)).astype(np.float32) / 255
    Image.fromarray((hum * 255).astype(np.uint8)).save(CACHE)
ycc = np.asarray(im.convert("YCbCr")).astype(np.float32)
Y, Cb, Cr = ycc[..., 0], ycc[..., 1], ycc[..., 2]
skin = (Cr > 140) & (Cr < 178) & (Cb > 82) & (Cb < 122) & (Y > 60) & (Y < 235)
skin = ndi.binary_opening(skin, iterations=2)
e = ndi.binary_erosion(skin, iterations=5)
lab, n = ndi.label(e)
hit = np.unique(lab[(hum > 0.3) & e]); hit = hit[hit > 0]
arms = ndi.binary_dilation(np.isin(lab, hit), iterations=6) & skin
arms = ndi.binary_fill_holes(ndi.binary_closing(arms, iterations=4))
# the phone: its dark frame around the green screen
phone = ndi.binary_fill_holes(ndi.binary_dilation(scr, iterations=16) & ((rgb.max(-1) < 110) | scr))
phone = ndi.binary_closing(phone | scr, iterations=3)
mask = ndi.gaussian_filter((arms | phone).astype(np.float32), 1.0)
# make the screen transparent (live player shows through), keep its edge crisp
scr_soft = ndi.gaussian_filter(ndi.binary_dilation(scr, iterations=2).astype(np.float32), .8)
mask = mask * (1 - scr_soft)
# forearms sink into the foam: fade the lower part
yy = np.mgrid[0:H, 0:W][0].astype(np.float32)
fade = np.clip(1 - (yy - H * .70) / (H * .26), 0, 1) ** 1.3
mask *= fade
xx = np.mgrid[0:H, 0:W][1].astype(np.float32)
mask[: int(H * .62), :34] = 0                                     # a sliver of the faucet at the left edge
mask *= np.clip(xx / 46, 0, 1) ** .8                               # no hard cut where the crop ends

# de-spill: pull green out of edge pixels next to the screen
spill = np.clip((g - np.maximum(r, b)) / 60, 0, 1) * ndi.binary_dilation(scr, iterations=14)
rgb[..., 1] = g - (g - np.maximum(r, b)) * spill
rgb = np.clip(rgb, 0, 255)

out = Image.fromarray(np.dstack([rgb, mask * 255]).astype(np.uint8), "RGBA")
bbox = out.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox()
out = out.crop(bbox)
cw, ch = out.size
cpct = [[round(float(x - bbox[0]) / cw * 100, 3), round(float(y - bbox[1]) / ch * 100, 3)] for x, y in corners]
for w in (520, 900):
    rs = out.resize((w, round(ch * w / cw)), Image.LANCZOS)
    rs.save(OUT / f"hero-hands-{w}.webp", "WEBP", quality=88, method=6)
meta = {"w": cw, "h": ch, "screen_pct": cpct, "source": "AI-generated photo (vidIQ), cut out locally with rembg"}
(OUT / "hero-hands.json").write_text(json.dumps(meta))
prev = Image.new("RGBA", out.size, (200, 205, 225, 255)); prev.alpha_composite(out)
prev.convert("RGB").save("/tmp/claude-0/s/099332623288/scratchpad/hands-check.png")
print(json.dumps(meta))
