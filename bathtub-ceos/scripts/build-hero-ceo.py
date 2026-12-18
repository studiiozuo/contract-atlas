#!/usr/bin/env python3
"""Hero portrait: transparent cut-out of the founder in the tub → responsive AVIF + WebP.

Source  higgsfield/raw/office-bathtub.png   (AI-generated campaign render)
Steps   1. background removal (rembg, local and free) with enclosed-hole fill
        2. the tub runs off the left of the frame: that edge is sealed so the tub interior stays solid
        3. small champagne-gold "BC" embroidery on the robe lapel, shaded by the terry texture
        4. trimmed, exported at 640 / 960 / 1400 px wide as AVIF and WebP with alpha
Output  preview/assets/img/hero-ceo-<w>.{avif,webp} and prints the phone's position (% of the image),
        which assets/js/hero.js uses to anchor the interface that emerges from the phone.

Magnific is NOT run by this script (no Magnific connection was available). For a Magnific pass,
see docs/hero-magnific.md and drop the enhanced PNG in as higgsfield/raw/office-bathtub.png.
Free alternative used on the site: scripts/enhance-hero-free.py (Real-ESRGAN + GFPGAN), then
    HERO_SRC=higgsfield/raw/office-bathtub.enhanced.png python3 scripts/build-hero-ceo.py
"""
import io, os, pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import binary_fill_holes
from rembg import remove, new_session
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / os.environ.get("HERO_SRC", "higgsfield/raw/office-bathtub.png")
OUT = ROOT / "preview/assets/img"
PHONE = (960, 655)            # phone centre in the source render (px)
BADGE = (1262, 712, -8, 30)   # lapel embroidery: centre x, y, angle, size

rgb = Image.open(SRC).convert("RGB")
# coordinates above are for the 1744 px-wide render; scale them if the source was upscaled (e.g. by Magnific)
k = rgb.width / 1744
PHONE = (round(PHONE[0] * k), round(PHONE[1] * k))
BADGE = (round(BADGE[0] * k), round(BADGE[1] * k), BADGE[2], round(BADGE[3] * k))
cut = remove(rgb, session=new_session("isnet-general-use"), post_process_mask=True)
a = np.asarray(cut.getchannel("A")).copy()
solid = a > 128
seal = solid.copy()
col = np.where(solid[:, 0])[0]
if len(col):                                   # tub leaves the frame on the left: seal that edge
    seal[col.min():col.max() + 1, 0:2] = True
holes = binary_fill_holes(seal) & ~solid
a[holes] = 255
im = rgb.copy(); im.putalpha(Image.fromarray(a)); im = im.convert("RGBA")

# lapel embroidery
f = TTFont(ROOT / "preview/assets/fonts/nx-orbitron-900.woff2"); f.flavor = None
buf = io.BytesIO(); f.save(buf); buf.seek(0)
font = ImageFont.truetype(buf, BADGE[3])
try: font.set_variation_by_axes([800])
except Exception: pass
W = 200
mask = Image.new("L", (W, W), 0)
ImageDraw.Draw(mask).text((W // 2, W // 2), "BC", font=font, fill=255, anchor="mm")
mask = mask.rotate(BADGE[2], resample=Image.BICUBIC)
m = np.asarray(mask).astype(np.float32) / 255
x0, y0 = BADGE[0] - W // 2, BADGE[1] - W // 2
reg = np.asarray(im.crop((x0, y0, x0 + W, y0 + W))).astype(np.float32)
lum = reg[..., :3].mean(axis=2) / 255
thread = np.array([201, 168, 106], np.float32)[None, None, :] * (0.55 + 0.55 * lum[..., None])
emb = np.asarray(mask.filter(ImageFilter.EMBOSS)).astype(np.float32) / 255 - 0.5
thread = np.clip(thread * (1 + emb[..., None] * 0.6), 0, 255)
al = (m * 0.92)[..., None]
reg[..., :3] = reg[..., :3] * (1 - al) + thread * al
im.paste(Image.fromarray(reg.astype(np.uint8), "RGBA"), (x0, y0))

box = im.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox()
im = im.crop(box)
px = (PHONE[0] - box[0]) / im.width * 100
py = (PHONE[1] - box[1]) / im.height * 100
for w in (640, 960, 1400):
    r = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    r.save(OUT / f"hero-ceo-{w}.webp", "WEBP", quality=82, method=6)
    r.save(OUT / f"hero-ceo-{w}.avif", "AVIF", quality=60)
print(f"size {im.width}x{im.height}  aspect {im.width / im.height:.4f}  phone at {px:.1f}% , {py:.1f}%")
for p in sorted(OUT.glob("hero-ceo-*")): print(f"  {p.name}  {p.stat().st_size // 1024} KB")
