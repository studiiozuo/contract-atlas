#!/usr/bin/env python3
"""Render the seamless bath-water caustics tile used by the site background.

Bath light refracted through moving water makes bright, net-like ridges on the tub floor.
This sums cosine waves whose frequencies are whole numbers of cycles per tile (so the tile
repeats without a seam), warps the field with a second wave set, then keeps the thin ridges
where the field crosses zero. Output: preview/assets/img/bath-caustics.webp (RGBA, white
ridges on transparent; the CSS tints and fades it).

numpy + Pillow only. Run:  python3 scripts/build-caustics.py
"""
import pathlib
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
N = 512
rng = np.random.default_rng(11)
y, x = np.mgrid[0:N, 0:N] / N * 2 * np.pi          # one tile = one period


def waves(count, lo, hi, amp=1.0):
    f = np.zeros((N, N))
    for _ in range(count):
        kx, ky = rng.integers(lo, hi + 1, 2) * rng.choice([-1, 1], 2)
        f += amp * np.cos(kx * x + ky * y + rng.uniform(0, 2 * np.pi)) / count
    return f


# domain warp keeps it organic but still periodic (warp terms are periodic too)
wx, wy = waves(5, 1, 3) * 0.9, waves(5, 1, 3) * 0.9
xs, ys = x + wx, y + wy
field = np.zeros((N, N))
for _ in range(7):
    kx, ky = rng.integers(2, 6, 2) * rng.choice([-1, 1], 2)
    field += np.cos(kx * xs + ky * ys + rng.uniform(0, 2 * np.pi))
field /= np.abs(field).max()

ridge = np.exp(-(field / 0.075) ** 2)                 # thin bright lines at the zero set
glow = np.exp(-(field / 0.28) ** 2) * 0.35            # soft light around them
a = np.clip(ridge * 0.85 + glow, 0, 1)
a = (a ** 1.2 * 255).astype(np.uint8)
img = Image.fromarray(np.dstack([np.full((N, N, 3), 255, np.uint8), a]), "RGBA")
out = ROOT / "preview/assets/img/bath-caustics.webp"
img.save(out, "WEBP", quality=82, method=6)
print("wrote", out.relative_to(ROOT), out.stat().st_size // 1024, "KB")
