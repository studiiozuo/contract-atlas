"""Offline procedural still generator — the last-resort fallback.

Produces palette-driven cinematic plates (gradient sky, skyline silhouettes, light
streaks, bokeh, grain) with PIL. This is MOTION-GRAPHICS / PROCEDURAL ART, NOT AI:
assets are stored with native_ai=0 and the dashboard/QC label them as fallback.
"""
from __future__ import annotations

import random

from PIL import Image, ImageDraw, ImageFilter

from .base import ImageRequest, Provider, ProviderInfo


def _hex(c: str) -> tuple[int, int, int]:
    c = c.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


class Procedural(Provider):
    info = ProviderInfo(
        id="procedural",
        name="Procedural motion-graphics plates (offline)",
        kind="procedural",
        models="PIL procedural compositor (not AI)",
        license="Generated locally — no third-party license restrictions",
        hardware="CPU only",
        priority=99,
        native_ai=False,
    )

    def health(self) -> tuple[str, str]:
        return "available", "Always available offline (fallback — not AI-generated)"

    def generate_image(self, req: ImageRequest) -> dict:
        rnd = random.Random(req.seed)
        pal = [_hex(c) for c in (req.palette or ["#0b0b12", "#7c3aed", "#22d3ee", "#f5f5f5"])]
        w, h = req.width, req.height
        top, mid = pal[0], pal[1 % len(pal)]
        img = Image.new("RGB", (w, h))
        px = ImageDraw.Draw(img)
        for y in range(h):
            t = y / h
            col = tuple(int(top[i] * (1 - t) + mid[i] * t * 0.85) for i in range(3))
            px.line([(0, y), (w, y)], fill=col)
        glow = Image.new("RGB", (w, h))
        gd = ImageDraw.Draw(glow)
        for _ in range(40):
            r = rnd.randint(w // 60, w // 18)
            x, y = rnd.randint(0, w), rnd.randint(0, int(h * 0.7))
            c = pal[rnd.randint(1, len(pal) - 1)]
            gd.ellipse([x - r, y - r, x + r, y + r], fill=c)
        glow = glow.filter(ImageFilter.GaussianBlur(w / 60))
        img = Image.blend(img, glow, 0.35)
        d = ImageDraw.Draw(img)
        # skyline layers (near layers darker)
        for layer in range(3):
            base_y = int(h * (0.55 + 0.12 * layer))
            shade = tuple(max(0, int(v * (0.35 - layer * 0.1))) for v in top)
            x = 0
            while x < w:
                bw = rnd.randint(w // 40, w // 12)
                bh = rnd.randint(h // 10, int(h * (0.45 - layer * 0.08)))
                d.rectangle([x, base_y - bh, x + bw, h], fill=shade)
                if layer == 0:
                    for wy in range(base_y - bh + 8, h, 18):
                        for wx in range(x + 6, x + bw - 6, 14):
                            if rnd.random() < 0.25:
                                d.rectangle([wx, wy, wx + 5, wy + 8], fill=pal[-1] if rnd.random() < .6 else pal[2 % len(pal)])
                x += bw + rnd.randint(0, w // 80)
        # light streaks
        streak = Image.new("RGB", (w, h))
        sd = ImageDraw.Draw(streak)
        for _ in range(6):
            y = rnd.randint(int(h * .6), h)
            sd.line([(0, y), (w, y - rnd.randint(-80, 80))], fill=pal[2 % len(pal)], width=rnd.randint(2, 6))
        img = Image.blend(img, Image.composite(streak, img, streak.convert("L")).filter(ImageFilter.GaussianBlur(3)), 0.5)
        req.out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(req.out_path, quality=92)
        return {"width": w, "height": h, "model": "procedural"}
