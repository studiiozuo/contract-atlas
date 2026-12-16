"""Light-blue matte marble finish for the hero clawfoot tub (free, local: numpy + scipy).

Used by scripts/build-hero-bubble.py before the foam is stamped. The tub body (low-saturation enamel in the
source render) is re-surfaced in the site's warm blue (--color-sun #A9B9FF family) with soft marble veining;
the source's own shading is kept but its glossy highlights are flattened so the finish reads as matte stone.
The gold claw feet (saturated warm pixels) are left untouched.
"""
import numpy as np
from scipy.ndimage import gaussian_filter, binary_closing, binary_fill_holes, binary_dilation, label

BASE = np.array([188, 201, 244], np.float32)     # light, slightly warm blue (lighter than --color-sun #A9B9FF)
CLOUD = np.array([214, 223, 250], np.float32)    # pale cloudy patches in the stone
VEIN = np.array([104, 126, 212], np.float32)      # deep blue veins (toward --color-pop #3154FF, desaturated)
VEIN_HI = np.array([240, 244, 255], np.float32)  # thin white quartz veins


def _fbm(h, w, rng, octaves=5, base=220.0):
    out = np.zeros((h, w), np.float32)
    amp, tot, sig = 1.0, 0.0, base
    for _ in range(octaves):
        n = gaussian_filter(rng.standard_normal((h, w)).astype(np.float32), sig)
        n /= n.std() + 1e-6
        out += amp * n
        tot += amp
        amp *= 0.5
        sig /= 2.0
    return out / tot


def masks(img, alpha):
    """tub-body weight (0..1) and gold-foot mask from an RGB float image and its cut-out alpha."""
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    mx = img.max(axis=2); mn = img.min(axis=2)
    sat = (mx - mn) / (mx + 1e-3)
    warm = (r > b + 18) & (r >= g)
    gold = (sat > 0.32) & warm & (mx > 40)
    gold = gaussian_filter(gold.astype(np.float32), 2.0) > 0.35
    gold = binary_fill_holes(binary_closing(gold, iterations=9))    # the feet's own bright highlights are gold too
    gold = binary_dilation(gold, iterations=2)
    body = np.clip((alpha - 0.3) / 0.4, 0, 1) * (~gold)
    lab, n = label(body > 0.5)                                         # keep only the tub wall itself:
    if n > 1:                                                          # drops floor-shadow slivers under the feet
        big = np.argmax(np.bincount(lab.ravel())[1:]) + 1
        body *= binary_dilation(lab == big, iterations=2)
    return body.astype(np.float32), gold


def apply(img, alpha, seed=7, scale=1.0):
    """Return img with the tub body re-surfaced in matte blue marble. img: HxWx3 float32 0..255."""
    h, w = img.shape[:2]
    body, _ = masks(img, alpha)
    rng = np.random.default_rng(seed)
    lum = img @ np.array([0.299, 0.587, 0.114], np.float32)
    ref = np.median(lum[body > 0.9]) if (body > 0.9).any() else 200.0
    shade = lum / max(ref, 1)
    # matte: keep broad form shading, flatten gloss (blur + soft-clip highlights)
    shade = 0.55 * gaussian_filter(shade, 2.0 * scale) + 0.45 * gaussian_filter(shade, 14 * scale)
    shade = np.where(shade > 1, 1 + np.tanh((shade - 1) * 2.2) * 0.06, shade)
    shade = np.clip(shade, 0.25, 1.08) ** 0.9

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) / scale
    turb = _fbm(h, w, rng, base=180 * scale)
    turb2 = _fbm(h, w, rng, base=60 * scale)
    # long diagonal veins, warped by turbulence
    ph = (xx * 0.0030 + yy * 0.0016) * np.pi * 2 + turb * 9.0 + turb2 * 2.4
    v = np.abs(np.sin(ph))
    fade = np.clip(_fbm(h, w, rng, base=70 * scale) * 0.9 + 0.35, 0, 1)   # veins come and go, like real stone
    vein = np.clip(1 - v / 0.05, 0, 1) ** 1.4 * fade               # thin core
    vein_soft = np.clip(1 - v / 0.28, 0, 1) ** 2.2 * 0.28 * fade   # mineral haze around it
    ph2 = (xx * -0.0018 + yy * 0.0049) * np.pi * 2 + turb2 * 4.0 + turb * 1.5
    hi = np.clip(1 - np.abs(np.sin(ph2)) / 0.035, 0, 1) * (gaussian_filter(rng.standard_normal((h, w)).astype(np.float32), 90 * scale) > 0.0)
    cloud = np.clip(_fbm(h, w, rng, base=120 * scale) * 0.5 + 0.5, 0, 1)
    grain = gaussian_filter(rng.standard_normal((h, w)).astype(np.float32), 0.8) * 2.2

    col = BASE[None, None] * (1 - cloud[..., None] * 0.55) + CLOUD[None, None] * (cloud[..., None] * 0.55)
    vmix = np.clip(vein * 0.5 + vein_soft, 0, 0.55)[..., None]
    col = col * (1 - vmix) + VEIN[None, None] * vmix
    col = col * (1 - hi[..., None] * 0.6) + VEIN_HI[None, None] * hi[..., None] * 0.6
    col = col * shade[..., None] + grain[..., None]
    col = np.clip(col, 0, 255)
    k = body[..., None]
    return img * (1 - k) + col * k
