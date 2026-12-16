#!/usr/bin/env python3
"""Foam bank that hugs the bottom edge of the live Season 1 player while it rests in the hero tub.

Free and local, numpy only, in the same style as the hero foam (scripts/build-hero-bubble.py):
light from the upper left, soft cloud-like puffs, then a scatter of tiny bubbles with rims and
glints and a few iridescent ones. The player sits behind this strip, so it looks propped in the foam.

Output  preview/assets/img/dock-foam.webp  (1200 x 380, alpha)
Run     python3 scripts/build-dock-foam.py
"""
import pathlib
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "preview/assets/img/dock-foam.webp"
W, H = 1200, 380
rng = np.random.default_rng(23)
L = np.array([-0.62, -0.58, 0.53]); L /= np.linalg.norm(L)

cov = np.zeros((H, W), np.float32)      # foam coverage
hgt = np.full((H, W), -1e9, np.float32)  # height field (top-most puff wins)
img = np.zeros((H, W, 3), np.float32)

def puff(cx, cy, r, tone):
    s = int(r) + 2
    y0, y1, x0, x1 = max(0, int(cy) - s), min(H, int(cy) + s + 1), max(0, int(cx) - s), min(W, int(cx) + s + 1)
    if y0 >= y1 or x0 >= x1: return
    y, x = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    dx, dy = (x - cx) / r, (y - cy) / r
    d2 = dx * dx + dy * dy
    m = d2 < 1
    z = np.sqrt(np.clip(1 - d2, 0, 1))
    h = cy * 0.55 + z * r
    top = m & (h > hgt[y0:y1, x0:x1])
    n = np.stack([dx, dy, z], -1)
    lam = np.clip((n @ L), 0, 1)
    sss = 0.5 + 0.5 * z                                                     # soft, scattered light
    ao = 0.80 + 0.20 * z ** .6                                                  # rounded: darker toward each puff's rim
    col = np.array([240, 243, 250], np.float32) * (0.74 + 0.20 * lam[..., None] + 0.10 * sss[..., None]) * ao[..., None] * tone
    col = col + np.array([-10, -6, 6], np.float32) * (1 - lam[..., None])   # cool shade
    reg = img[y0:y1, x0:x1]
    reg[top] = col[top]
    hgt[y0:y1, x0:x1][top] = h[top]
    edge = np.clip((1 - np.sqrt(d2)) * r / 1.6, 0, 1)
    cov[y0:y1, x0:x1] = np.maximum(cov[y0:y1, x0:x1], edge)

# a bank: big puffs low down, smaller ones along a lumpy crest
crest = lambda x: 205 + 26 * np.sin(x / 140 + 1.3) + 18 * np.sin(x / 53) + 70 * (np.abs(x - W / 2) / (W / 2)) ** 2
for _ in range(220):
    x = rng.uniform(-30, W + 30); r = rng.uniform(46, 96)
    puff(x, rng.uniform(crest(x) + r * .6, H + 40), r, rng.uniform(.93, 1.0))
for _ in range(420):
    x = rng.uniform(-10, W + 10); r = rng.uniform(14, 44) * (1 - 0.35 * abs(x - W / 2) / (W / 2))
    puff(x, crest(x) + rng.normal(10, 14), r, rng.uniform(.95, 1.03))

img = np.clip(img, 0, 255)
# fine bubble texture with rims and glints
ys, xs = np.nonzero(cov > .6)
for i in rng.choice(len(ys), 5200, replace=False):
    r = rng.uniform(2.2, 6.5) * (1 + rng.pareto(3)); r = min(r, 11)
    s = int(r) + 2; cy, cx = ys[i], xs[i]
    if cy - s < 0 or cx - s < 0 or cy + s + 1 > H or cx + s + 1 > W: continue
    y, x = np.mgrid[-s:s + 1, -s:s + 1].astype(np.float32)
    d = np.sqrt(x * x + y * y) / r
    ring = np.exp(-((d - .95) / .13) ** 2)
    glint = np.exp(-(((x + .38 * r) / (.2 * r)) ** 2 + ((y + .42 * r) / (.2 * r)) ** 2))
    img[cy - s:cy + s + 1, cx - s:cx + s + 1] *= (1 - .035 * ring + .06 * glint)[..., None]
# a few iridescent bubbles on the crest
film = [np.array(c, np.float32) for c in ((255, 150, 215), (120, 225, 255), (255, 228, 130), (175, 155, 255))]
for _ in range(9):
    x = int(rng.uniform(80, W - 80)); y = int(crest(x) + rng.uniform(4, 40)); r = rng.uniform(9, 20)
    s = int(r) + 3
    if y - s < 0 or y + s + 1 > H: continue
    yy, xx = np.mgrid[-s:s + 1, -s:s + 1].astype(np.float32)
    d = np.sqrt(xx * xx + yy * yy) / r
    k = rng.integers(len(film)); mix = (np.sin(np.arctan2(yy, xx) * 2) * .5 + .5)[..., None]
    rimc = film[k] * mix + film[(k + 2) % 4] * (1 - mix)
    rim = np.exp(-((d - .9) / .09) ** 2)[..., None]
    reg = img[y - s:y + s + 1, x - s:x + s + 1]
    reg[:] = reg * (1 - rim * .5) + rimc * rim * .5
    hl = np.exp(-(((xx + .4 * r) / (.16 * r)) ** 2 + ((yy + .44 * r) / (.11 * r)) ** 2))[..., None]
    reg[:] = reg * (1 - hl) + 255 * hl
    cov[y - s:y + s + 1, x - s:x + s + 1] = np.maximum(cov[y - s:y + s + 1, x - s:x + s + 1], (d < 1) * .95)

alpha = np.clip(gaussian_filter(cov, 1.2) * 1.15, 0, 1)
# melt into the tub foam: an elliptical fade toward the sides and the bottom, no straight edges
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
ex = (xx - W / 2) / (W / 2); ey = np.clip((yy - H * .30) / (H * .70), 0, 1)
melt = np.clip(1.25 - (ex ** 2 * 1.0 + ey ** 2 * .9) ** 1.4, 0, 1)
alpha *= melt
img = img * 1.04 + 6
out = Image.fromarray(np.dstack([np.clip(img, 0, 255), alpha * 255]).astype(np.uint8), "RGBA")
out.save(OUT, "WEBP", quality=86, method=6)
print(f"wrote {OUT.relative_to(ROOT)}  {OUT.stat().st_size // 1024} KB")
