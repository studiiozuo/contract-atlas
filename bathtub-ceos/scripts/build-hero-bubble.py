#!/usr/bin/env python3
"""Hero: a clawfoot tub heaped with bubble bath and a phone resting in the foam, no person.

Free and local. Starts from the existing campaign render (higgsfield/raw/office-bathtub.enhanced.png,
AI-generated), keeps the tub, and replaces everything inside and above the rim with procedurally
rendered foam. Nothing of the person in the source survives: every pixel above the foam line is
cleared and everything inside the rim is painted over.

Steps   1. cut the tub out of its background (rembg isnet-general-use, local; cached)
        2. foam = a heap of soft, cloud-like puffs lit from the window (upper left), then a fine
           bubble texture and a few glossy, thin-film bubbles on top; small spills over the lip
        3. a foam nest where the live Season 1 player sits (the page puts the real, working player
           there; HERO_DRAWN_PHONE=1 brings back the old drawn phone)
        4. trim and export 640 / 960 / 1400 px AVIF + WebP with alpha
Output  preview/assets/img/hero-bath-<w>.{avif,webp}; prints the phone's position in % of the image,
        which assets/js/hero.js uses to anchor the interface that rises out of the foam.
Run     python3 scripts/build-hero-bubble.py      (HERO_DEBUG=out.png also saves the full-size cut-out)
"""
import os, pathlib
import sys
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import binary_fill_holes, binary_opening, binary_dilation, gaussian_filter
from rembg import remove, new_session

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "higgsfield/raw/office-bathtub.enhanced.png"
OUT = ROOT / "preview/assets/img"
DEBUG = os.environ.get("HERO_DEBUG")
DRAWN_PHONE = os.environ.get("HERO_DRAWN_PHONE") == "1"
W, H = 1744, 2336
S = W / 872                          # guide points below were read off an 872 px wide preview
rng = np.random.default_rng(11)
L = np.array([-0.62, -0.58, 0.53]); L /= np.linalg.norm(L)       # window light, upper left

def P(pts): return [(x * S, y * S) for x, y in pts]

rgb = Image.open(SRC).convert("RGB").resize((W, H), Image.LANCZOS)
cache = ROOT / "higgsfield/raw/.tub-alpha.png"
if cache.exists():
    a = np.asarray(Image.open(cache)).copy()
else:
    a = np.asarray(remove(rgb, session=new_session("isnet-general-use"), post_process_mask=True, only_mask=True)).copy()
    solid = a > 128
    seal = solid.copy()
    col = np.where(solid[:, 0])[0]
    if len(col): seal[col.min():col.max() + 1, 0:2] = True
    a[binary_fill_holes(seal) & ~solid] = 255
    Image.fromarray(a).save(cache)

# ---- geometry (872-px preview coordinates) ---------------------------------------------------
MOUND = [(-10, 560), (0, 545), (40, 498), (95, 448), (160, 410), (240, 380), (330, 360), (420, 348),
         (500, 346), (580, 356), (660, 378), (735, 404), (795, 428), (832, 448), (842, 470)]
LIP = [(842, 470), (818, 478), (800, 515), (770, 570), (735, 625), (695, 680), (650, 735),
       (600, 790), (540, 845), (470, 893), (400, 925), (330, 945), (250, 950), (170, 938), (95, 915),
       (30, 892), (-10, 880)]
reg_im = Image.new("L", (W, H), 0)
ImageDraw.Draw(reg_im).polygon(P(MOUND + LIP), fill=255)
region = np.asarray(reg_im) > 0

above = Image.new("L", (W, H), 0)
ImageDraw.Draw(above).polygon(P([(-10, -10), (880, -10)] + MOUND[::-1]), fill=255)
alpha = a.astype(np.float32) / 255
alpha[np.asarray(above) > 0] = 0                      # nothing of the source survives above the foam line
yy_, xx_ = np.mgrid[-15:16, -15:16]
solid = alpha > .5
alpha[~binary_dilation(binary_opening(solid, structure=(xx_ ** 2 + yy_ ** 2) <= 225), iterations=3)] = 0   # stray floor-tile slivers

img = np.asarray(rgb).astype(np.float32).copy()
if os.environ.get("HERO_TUB_FINISH", "marble") == "marble":     # HERO_TUB_FINISH=enamel keeps the source's cream enamel
    import tub_marble                                            # light-blue matte marble on the exposed outer wall
    img = tub_marble.apply(img, alpha * (1 - region), scale=S)
cov_all = np.zeros((H, W), np.float32)
LIT = np.array([255, 255, 255], np.float32)
SHD = np.array([212, 220, 235], np.float32)

COLLAR = None
def stamp(cx, cy, R, squash=1.0, dim=1.0):
    """One soft foam puff: a sphere shaded with wrap lighting and a little ambient occlusion."""
    s = int(R * 1.05) + 2
    cx, cy = int(cx), int(cy)
    y0, y1, x0, x1 = max(cy - s, 0), min(cy + s + 1, H), max(cx - s, 0), min(cx + s + 1, W)
    if y0 >= y1 or x0 >= x1: return
    y, x = np.mgrid[y0 - cy:y1 - cy, x0 - cx:x1 - cx].astype(np.float32)
    y = y / squash
    d2 = (x * x + y * y) / (R * R)
    inside = d2 < 1
    z = np.sqrt(np.clip(1 - d2, 0, 1))
    nl = (x / R) * L[0] + (y / R) * L[1] + z * L[2]
    wrap = np.clip((nl + 0.75) / 1.75, 0, 1) ** 0.85
    ao = 1 - 0.12 * np.clip((y / R) * 1.2, 0, 1) * np.sqrt(np.clip(d2, 0, 1))
    col = (SHD * (1 - wrap[..., None]) + LIT * wrap[..., None]) * (ao * dim)[..., None]
    c = np.clip((1 - np.sqrt(d2)) * R / 1.6, 0, 1) * inside
    reg = img[y0:y1, x0:x1]
    reg[:] = reg * (1 - c[..., None]) + col * c[..., None]
    cov_all[y0:y1, x0:x1] = np.maximum(cov_all[y0:y1, x0:x1], c)
    if COLLAR is not None: COLLAR[y0:y1, x0:x1] = np.maximum(COLLAR[y0:y1, x0:x1], c)

# base layer: a soft, shadowed foam bed filling the whole opening (no source pixel shows through)
ys, xs = np.nonzero(region)
for i in rng.choice(len(ys), 700, replace=False):
    stamp(xs[i], ys[i], rng.uniform(26, 46) * S, 0.85, 0.93)
fill = region & (cov_all < .99)
img[fill] = SHD * 0.97
cov_all[region] = 1

# the heap: puffs from back to front, bigger and brighter on top, so the silhouette is a scalloped crown
puffs = []
for _ in range(520):
    i = rng.integers(len(ys)); x, y = xs[i], ys[i]
    top = np.interp(x / S, [p[0] for p in MOUND], [p[1] for p in MOUND]) * S
    t = np.clip((y - top) / (260 * S), 0, 1)              # 0 near the crown, 1 deep in the tub
    R = rng.uniform(22, 58) * S * (1.15 - 0.45 * t)
    puffs.append((y, x, R, 0.95 + 0.05 * (1 - t)))
for (x, top) in [(p[0] * S, p[1] * S) for p in MOUND[1:-1]] + [(rng.uniform(20, 830) * S, None) for _ in range(40)]:
    if top is None: top = np.interp(x / S, [p[0] for p in MOUND], [p[1] for p in MOUND]) * S
    R = rng.uniform(30, 64) * S
    puffs.append((top + R * rng.uniform(.1, .55), x + rng.normal(0, 8 * S), R, 1.0))
# spills over the front lip
for (x, y, R) in [(118, 928, 30), (206, 952, 24), (322, 958, 34), (452, 910, 22), (590, 806, 24),
                  (700, 684, 18), (58, 905, 22), (270, 965, 18), (380, 940, 22)]:
    puffs.append((y * S, x * S, R * S, 0.94))
for (y, x, R, dim) in sorted(puffs, key=lambda p: p[0] + p[2] * .3):
    stamp(x, y, R, rng.uniform(.82, .95), dim)

# ---- the phone, propped in the foam ---------------------------------------------------------
PH_C, PH_ANG = (470 * S, 300 * S), -13
pw, ph = int(80 * S), int(162 * S)
big = 4
R = 16 * big * S
if DRAWN_PHONE:
    pl = Image.new("RGBA", (pw * big, ph * big), 0)
    d = ImageDraw.Draw(pl)
    d.rounded_rectangle((0, 0, pw * big - 1, ph * big - 1), R, fill=(96, 98, 104, 255))                     # titanium edge
    d.rounded_rectangle((2 * big, 2 * big, pw * big - 2 * big, ph * big - 2 * big), R - 2 * big, fill=(52, 54, 60, 255))
    d.rounded_rectangle((4 * big, 4 * big, pw * big - 4 * big, ph * big - 4 * big), R - 4 * big, fill=(8, 9, 11, 255))
    sx0, sy0 = 8 * big, 8 * big
    sw, sh_ = pw * big - 16 * big, ph * big - 16 * big
    g = np.linspace(0, 1, sh_)[:, None, None]
    grad = np.array([49, 84, 255]) * (1 - g) ** 1.4 + np.array([16, 17, 20]) * (1 - (1 - g) ** 1.4)
    grad = np.broadcast_to(grad, (sh_, sw, 3)).astype(np.uint8)
    scr = Image.fromarray(np.dstack([grad, np.full((sh_, sw), 255, np.uint8)]), "RGBA")
    sd = ImageDraw.Draw(scr)
    sd.text((sw * .12, sh_ * .14), "", fill=(255, 255, 255))
    for i, (wid, col) in enumerate([(.30, (169, 185, 255)), (.66, (242, 242, 237)), (.50, (242, 242, 237)), (.40, (214, 190, 138))]):
        y = sh_ * (.20 + i * .075)
        sd.rounded_rectangle((sw * .12, y, sw * (.12 + wid), y + sh_ * .03), 6 * big, fill=col + (235,))
    pts = [(.12 + j * .076, .62 - .16 * v) for j, v in enumerate([.2, .35, .3, .5, .45, .7, .62, .9, 1.0, .95, 1.1])]
    sd.line([(sw * x, sh_ * y) for x, y in pts], fill=(169, 185, 255, 255), width=3 * big, joint="curve")
    for i in range(4):
        x = sw * (.12 + i * .2); y = sh_ * .78
        sd.rounded_rectangle((x, y, x + sw * .14, y + sw * .14), 9 * big, fill=(242, 242, 237, 70))
    m = Image.new("L", (sw, sh_), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, sw - 1, sh_ - 1), R - 8 * big, fill=255)
    pl.paste(scr, (sx0, sy0), m)
    d.rounded_rectangle((pw * big * .36, 12 * big, pw * big * .64, 20 * big), 5 * big, fill=(0, 0, 0, 255))  # island
    glare = Image.new("L", pl.size, 0)
    ImageDraw.Draw(glare).polygon([(0, ph * big * .02), (pw * big * .78, 0), (pw * big * .1, ph * big * .5), (0, ph * big * .56)], fill=40)
    glare = Image.fromarray(np.minimum(np.asarray(glare), np.asarray(pl.getchannel("A"))))
    wl = Image.new("RGBA", pl.size, (255, 255, 255, 255)); wl.putalpha(glare)
    pl = Image.alpha_composite(pl, wl)
    sunk = np.asarray(pl).copy(); sunk[int(sunk.shape[0] * .74):, :, 3] = 0; pl = Image.fromarray(sunk, "RGBA")   # lower quarter sits in the foam
    pl = pl.resize((pw, ph), Image.LANCZOS).rotate(PH_ANG, resample=Image.BICUBIC, expand=True)
    pos = (int(PH_C[0] - pl.width / 2), int(PH_C[1] - pl.height / 2))
    pa = Image.new("L", (W, H), 0); pa.paste(pl.getchannel("A"), pos)
    shadow = np.asarray(pa.filter(ImageFilter.GaussianBlur(14 * S))).astype(np.float32) / 255
    shadow = np.roll(np.roll(shadow, int(16 * S), 0), int(14 * S), 1) * cov_all * .30
    img = img * (1 - shadow[..., None])
    base = Image.fromarray(img.astype(np.uint8)).convert("RGBA")
    base.alpha_composite(pl, pos)
    img = np.asarray(base.convert("RGB")).astype(np.float32)
else:
    pa = Image.new("L", (W, H), 0)
pa = np.asarray(pa).astype(np.float32) / 255

# foam collar over the phone's lower part
COLLAR = np.zeros((H, W), np.float32)
by = PH_C[1] + ph * .22
for _ in range(70):
    stamp(PH_C[0] + rng.normal(0, 34 * S), by + abs(rng.normal(0, 14 * S)), rng.uniform(7, 18) * S, .85, 1.0)
img = np.clip(img, 0, 255)

phone_vis = pa * (1 - COLLAR)

# fine bubble texture: a multiplicative pattern of tiny bubbles with rims and glints
T = np.ones((H, W), np.float32)
yy, xx = np.nonzero((cov_all > .5) & (phone_vis < .1))
for i in rng.choice(len(yy), 30000, replace=False):
    r = rng.uniform(2.2, 7.5) * S / 2 * (1 + rng.pareto(3))
    r = min(r, 16 * S / 2)
    s = int(r) + 2; cy, cx = yy[i], xx[i]
    if cy - s < 0 or cx - s < 0 or cy + s + 1 > H or cx + s + 1 > W: continue
    y, x = np.mgrid[-s:s + 1, -s:s + 1].astype(np.float32)
    d = np.sqrt(x * x + y * y) / r
    ring = np.exp(-((d - 0.95) / 0.12) ** 2) * (0.5 + 0.5 * np.clip((y + x * .3) / r, 0, 1))
    glint = np.exp(-(((x + .38 * r) / (.2 * r)) ** 2 + ((y + .42 * r) / (.2 * r)) ** 2))
    pat = 1 - 0.02 * ring + 0.03 * glint
    T[cy - s:cy + s + 1, cx - s:cx + s + 1] *= pat
img = img * np.where(cov_all > 0, 1 + (T - 1) * (1 - phone_vis), 1)[..., None]

# a few glossy, iridescent bubbles sitting on the foam
film = [np.array(c, np.float32) for c in ((255, 150, 215), (120, 225, 255), (255, 228, 130), (175, 155, 255), (150, 255, 200))]
for _ in range(46):
    i = rng.integers(len(yy)); cy, cx = yy[i], xx[i]
    r = rng.uniform(7, 22) * S
    s = int(r) + 3
    if cy - s < 0 or cx - s < 0 or cy + s + 1 > H or cx + s + 1 > W: continue
    y, x = np.mgrid[-s:s + 1, -s:s + 1].astype(np.float32)
    d = np.sqrt(x * x + y * y) / r
    inside = np.clip((1 - d) * r / 1.2, 0, 1)
    ang = np.arctan2(y, x)
    k = rng.integers(len(film)); c1, c2 = film[k], film[(k + 2) % len(film)]
    mix = (np.sin(ang * 2 + rng.uniform(0, 6)) * .5 + .5)[..., None]
    rimc = c1 * mix + c2 * (1 - mix)
    rim = np.exp(-((d - 0.9) / 0.09) ** 2)[..., None]
    reg = img[cy - s:cy + s + 1, cx - s:cx + s + 1]
    reg[:] = reg * (1 - inside[..., None] * .10)                                   # film darkens a touch
    reg[:] = reg * (1 - rim * .55) + rimc * rim * .55
    hl = np.exp(-(((x + .4 * r) / (.16 * r)) ** 2 + ((y + .44 * r) / (.11 * r)) ** 2))[..., None]
    hl2 = np.exp(-(((x - .35 * r) / (.08 * r)) ** 2 + ((y - .5 * r) / (.06 * r)) ** 2))[..., None] * .6
    reg[:] = reg * (1 - hl - hl2) + 255 * (hl + hl2)
img = np.clip(img, 0, 255)

# soft shadow the foam spill casts onto the outer lip
sh = Image.fromarray((cov_all * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9 * S))
sh = np.roll(np.asarray(sh).astype(np.float32) / 255, int(7 * S), axis=0)
cast = np.clip(sh - cov_all, 0, 1) * 0.22
img = img * (1 - cast[..., None])

# the foam dissolves into the page: a soft outward feather, filled with foam white (never source pixels)
feather = np.clip(gaussian_filter(cov_all, 7 * S) * 1.6, 0, 1)
halo = (feather > cov_all) & (alpha < 0.5) & (pa < 0.5)
img[halo] = np.array([240, 243, 249], np.float32)
alpha = np.maximum(np.maximum(np.maximum(alpha, cov_all), pa), np.where(halo, feather, 0))
out = Image.fromarray(img.astype(np.uint8)).convert("RGBA")
out.putalpha(Image.fromarray((np.clip(alpha, 0, 1) * 255).astype(np.uint8)))
box = out.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox()
out = out.crop(box)
out.save(ROOT / "higgsfield/raw/bubble-render.png")      # full-size cut-out: alpha for scripts/import-magnific-hero.py
flat = Image.new("RGBA", out.size, (242, 242, 237, 255)); flat.alpha_composite(out)
flat.convert("RGB").save(ROOT / "higgsfield/raw/bubble-for-magnific.png")   # hand-off for a manual Magnific pass
if DEBUG: out.save(DEBUG)
px = (PH_C[0] - box[0]) / out.width * 100
py = (PH_C[1] - ph * .18 - box[1]) / out.height * 100
for w in (640, 960, 1400):
    r = out.resize((w, round(out.height * w / out.width)), Image.LANCZOS)
    r.save(OUT / f"hero-bath-{w}.webp", "WEBP", quality=84, method=6)
    r.save(OUT / f"hero-bath-{w}.avif", "AVIF", quality=62)
# data texture for the live foam shader (assets/js/hero.js): R = foam coverage (phone excluded), G = foam brightness
fm = np.clip(cov_all * (1 - phone_vis), 0, 1)
lum = np.clip((img.mean(axis=2) - 170) / 85, 0, 1) * fm
tex = np.dstack([fm * 255, lum * 255, np.zeros_like(fm)]).astype(np.uint8)
tex = Image.fromarray(tex, "RGB").crop(box)
tex.resize((384, round(tex.height * 384 / tex.width)), Image.LANCZOS).save(OUT / "hero-bath-foam.webp", "WEBP", quality=80, method=6)
print(f"size {out.width}x{out.height}  aspect {out.width / out.height:.4f}  phone at {px:.1f}% , {py:.1f}%")
nx = (PH_C[0] - box[0]) / out.width * 100
ny = (PH_C[1] + ph * .22 - box[1]) / out.height * 100
print(f"player nest (foam collar centre) at {nx:.1f}% , {ny:.1f}%   (hero.js DOCK / .cx-dock-at)")
for p in sorted(OUT.glob("hero-bath-*")): print(f"  {p.name}  {p.stat().st_size // 1024} KB")
