"""Free, local enhancement of the hero founder render (no Magnific, no paid API).

  Real-ESRGAN x4plus (BSD-3, xinntao)  -> detail upscale, brought back to 2x
  GFPGAN v1.4 (Apache-2.0, TencentARC) -> face restoration, blended gently
  Film grain                           -> keeps skin from looking plastic

Weights are downloaded from the projects' GitHub releases into ~/.sr :
  https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth
  https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth

Usage:  python3 scripts/enhance-hero-free.py
        HERO_SRC=higgsfield/raw/office-bathtub.enhanced.png python3 scripts/build-hero-ceo.py
"""
import pathlib, sys
import numpy as np, torch
from PIL import Image, ImageFilter
from spandrel import ModelLoader

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "higgsfield/raw/office-bathtub.png"
OUT = ROOT / "higgsfield/raw/office-bathtub.enhanced.png"
W = pathlib.Path.home() / ".sr"
FACE = (1080, 455, 230)   # face centre x, y and half-size in the 1744 px source
torch.set_num_threads(4)
# GFPGAN redraws this face (heavier brows, narrower eyes, waxier skin), so it is off by default.
FACE_WEIGHT = float(__import__("os").environ.get("FACE_WEIGHT", "0"))

def to_t(im): return torch.from_numpy(np.asarray(im, np.float32) / 255).permute(2, 0, 1)[None]
def to_im(t): return Image.fromarray((t[0].permute(1, 2, 0).clamp(0, 1).numpy() * 255 + .5).astype(np.uint8))

src = Image.open(SRC).convert("RGB")
sw, sh = src.size

# 1 · Real-ESRGAN, tiled with overlap (cached: the face step can be re-tuned without re-running it)
CACHE = ROOT / "higgsfield/raw/.esrgan-2x.png"
def esrgan():
  esr = ModelLoader().load_from_file(W / "RealESRGAN_x4plus.pth").eval()
  T, P, S = 256, 16, 4
  x = to_t(src); out = torch.zeros(1, 3, sh * S, sw * S)
  tiles = [(ty, tx) for ty in range(0, sh, T) for tx in range(0, sw, T)]
  with torch.inference_mode():
      for n, (ty, tx) in enumerate(tiles):
          y0, x0 = max(ty - P, 0), max(tx - P, 0)
          y1, x1 = min(ty + T + P, sh), min(tx + T + P, sw)
          r = esr(x[:, :, y0:y1, x0:x1])
          oy, ox = (ty - y0) * S, (tx - x0) * S
          th, tw = (min(ty + T, sh) - ty) * S, (min(tx + T, sw) - tx) * S
          out[:, :, ty * S:ty * S + th, tx * S:tx * S + tw] = r[:, :, oy:oy + th, ox:ox + tw]
          print(f"\rtile {n + 1}/{len(tiles)}", end="", file=sys.stderr)
  print(file=sys.stderr)
  return to_im(out).resize((sw * 2, sh * 2), Image.LANCZOS)
up = Image.open(CACHE).convert("RGB") if CACHE.exists() else esrgan()
up.save(CACHE)

# blend with a plain Lanczos 2x so texture stays photographic, not painted
base = src.resize((sw * 2, sh * 2), Image.LANCZOS)
img = Image.blend(base, up, 0.7)

# 2 · GFPGAN on the face, feathered in at partial strength (only when FACE_WEIGHT > 0)
cx, cy, h = (v * 2 for v in FACE)
box = (cx - h, cy - h, cx + h, cy + h)
if FACE_WEIGHT > 0:
  gfp = ModelLoader().load_from_file(W / "GFPGANv1.4.pth").eval()
  crop = img.crop(box).resize((512, 512), Image.LANCZOS)
  with torch.inference_mode():
      f = gfp(to_t(crop))                      # spandrel normalises GFPGAN's input/output itself (0..1)
      f = (f[0] if isinstance(f, (tuple, list)) else f)
  fixed = to_im(f).resize((2 * h, 2 * h), Image.LANCZOS)
  fixed = Image.blend(img.crop(box), fixed, FACE_WEIGHT)
  yy, xx = np.mgrid[-1:1:2 * h * 1j, -1:1:2 * h * 1j]
  mask = Image.fromarray((np.clip((1 - np.hypot(xx, yy)) * 3, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(h / 12))
  img.paste(fixed, box[:2], mask)

# 3 · fine luminance grain (anti-plastic)
rng = np.random.default_rng(7)
a = np.asarray(img, np.float32)
g = rng.normal(0, 2.2, a.shape[:2])[..., None]
img = Image.fromarray(np.clip(a + g, 0, 255).astype(np.uint8))

img.save(OUT)
img.crop(box).save(ROOT / "higgsfield/raw/face-check.png")
print("wrote", OUT, img.size)
