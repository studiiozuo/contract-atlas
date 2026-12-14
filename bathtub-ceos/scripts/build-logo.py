#!/usr/bin/env python3
"""BATHTUB CEOs — "Rising Bubble" mark (v4, condensed abstraction).

Three primitives on a 64-unit grid:
  • the tub   — lower half of a superellipse, flat rim (the bath, the desk, the base)
  • the bubble — one circle rising off-centre (the idea / the AI node / the CEO's head above water)
  • the bead   — a small trailing bubble (momentum; the agent that follows)

Palette (v5, "Boardroom"): carbon tub, electric-cobalt bubble, signal-orange bead.

Everything else (2D symbols, favicon, lockups, the 3D lathe profile in
logo3d.js) is derived from the numbers in GEOM, so every rendering matches.

The wordmark is set in the theme's own type system (Unbounded + Instrument
ExtraBold) and converted to outlines with fontTools, so the lockup SVGs
need no webfonts.

Usage:  python3 scripts/build-logo.py      (needs: fonttools, brotli)
Writes: brand/logo/{mark,mark-white,mark-mono,lockup,lockup-white,geometry}.*,
        preview/favicon.svg, and the #i-mark / #i-glyph symbols in
        src/partials/header.html.
"""
import json, math, re
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "node_modules/@fontsource-variable"
SERIF = ROOT / "node_modules/@fontsource/instrument-serif/files"

INK, VIOLET, PINK, CREAM = "#0C0D10", "#2E5BFF", "#FF5A1F", "#F2F1EC"  # carbon, cobalt, signal orange, bone

GEOM = {
    "grid": 64,
    "tub":    {"cx": 32.0, "rim": 36.0, "a": 27.0, "b": 22.0, "n": 2.6},
    "bubble": {"cx": 40.5, "cy": 19.0, "r": 9.5},
    "bead":   {"cx": 23.0, "cy": 25.5, "r": 3.4},
}


def f(v):  # compact number
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def tub_d(g=GEOM["tub"], steps=40):
    """Lower half of a superellipse |x/a|^n + |y/b|^n = 1, closed by the flat rim."""
    cx, rim, a, b, n = g["cx"], g["rim"], g["a"], g["b"], g["n"]
    pts = []
    for i in range(steps + 1):
        t = math.pi * i / steps  # 0 → π  (right rim → bottom → left rim)
        c, s = math.cos(t), math.sin(t)
        x = cx + a * math.copysign(abs(c) ** (2 / n), c)
        y = rim + b * abs(s) ** (2 / n)
        pts.append((x, y))
    return "M" + " L".join(f"{f(x)} {f(y)}" for x, y in pts) + "Z"


def circle_d(c):
    x, y, r = c["cx"], c["cy"], c["r"]
    return f"M{f(x - r)} {f(y)}a{f(r)} {f(r)} 0 1 0 {f(2 * r)} 0a{f(r)} {f(r)} 0 1 0 {f(-2 * r)} 0Z"


TUB, BUBBLE, BEAD = tub_d(), circle_d(GEOM["bubble"]), circle_d(GEOM["bead"])


def mark_svg(tub=INK, bubble=VIOLET, bead=PINK, size=None):
    wh = f' width="{size}" height="{size}"' if size else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"{wh}>'
            f'<path fill="{tub}" d="{TUB}"/><path fill="{bubble}" d="{BUBBLE}"/><path fill="{bead}" d="{BEAD}"/></svg>')


# ---------------------------------------------------------------- wordmark → outlines
def glyph_run(font, text, size, x0, baseline, tracking=0.0):
    """Return (svg path d, advance) for text set in `font` at `size` px."""
    upm = font["head"].unitsPerEm
    cmap, gs, hmtx = font.getBestCmap(), font.getGlyphSet(), font["hmtx"]
    k = size / upm
    out, x = [], x0
    for ch in text:
        name = cmap.get(ord(ch))
        if name is None:
            continue
        pen = SVGPathPen(gs)
        gs[name].draw(TransformPen(pen, (k, 0, 0, -k, x, baseline)))
        out.append(pen.getCommands())
        x += hmtx[name][0] * k + tracking * size
    return " ".join(out), x - tracking * size


def lockup_svg(ink=INK, accent=VIOLET, mark=None):
    unb = TTFont(FONTS / "unbounded/files/unbounded-latin-wght-normal.woff2")
    unb = instantiateVariableFont(unb, {"wght": 800})
    mark = mark or (ink, accent, PINK)
    # mark at 0..64, wordmark baseline on the tub's optical centre
    d1, x = glyph_run(unb, "BATHTUB", 26, 78, 46, tracking=-0.01)
    d2, x = glyph_run(unb, "CEOs", 26, x + 7, 46, tracking=-0.01)
    w = math.ceil(x + 2)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} 64" role="img" aria-label="BATHTUB CEOs">'
            f'<path fill="{mark[0]}" d="{TUB}"/><path fill="{mark[1]}" d="{BUBBLE}"/><path fill="{mark[2]}" d="{BEAD}"/>'
            f'<path fill="{ink}" d="{d1}"/><path fill="{accent}" d="{d2}"/></svg>')


def main():
    out = ROOT / "brand/logo"; out.mkdir(parents=True, exist_ok=True)
    for old in ("paths.json",):
        (out / old).unlink(missing_ok=True)
    (out / "mark.svg").write_text(mark_svg())
    (out / "mark-white.svg").write_text(mark_svg(CREAM, "#6F8BFF", PINK))
    (out / "mark-mono.svg").write_text(mark_svg(INK, INK, INK))
    (out / "lockup.svg").write_text(lockup_svg())
    (out / "lockup-white.svg").write_text(lockup_svg(CREAM, "#8FA6FF", (CREAM, "#6F8BFF", PINK)))
    (out / "geometry.json").write_text(json.dumps({**GEOM, "paths": {"tub": TUB, "bubble": BUBBLE, "bead": BEAD}}, indent=2))

    # Favicon: cream rounded tile so it reads on dark and light browser chrome
    fav = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="{CREAM}"/>'
           f'<g transform="translate(6 4) scale(.8125)"><path fill="{INK}" d="{TUB}"/><path fill="{VIOLET}" d="{BUBBLE}"/><path fill="{PINK}" d="{BEAD}"/></g></svg>')
    (ROOT / "preview/favicon.svg").write_text(fav)

    # Header sprite symbols (colour mark + currentColor glyph)
    sym = (f'<symbol id="i-mark" viewBox="0 0 64 64"><path fill="var(--mark-tub,{INK})" d="{TUB}"/>'
           f'<path class="mark-bubble" fill="var(--mark-bubble,{VIOLET})" d="{BUBBLE}"/><path class="mark-bead" fill="var(--mark-bead,{PINK})" d="{BEAD}"/></symbol>'
           f'<symbol id="i-glyph" viewBox="0 0 64 64"><g fill="currentColor"><path d="{TUB}"/><path d="{BUBBLE}"/><path d="{BEAD}"/></g></symbol>')
    hdr = ROOT / "src/partials/header.html"
    html = hdr.read_text()
    # Inline, animatable mark (header + page curtain): separate tub / bubble / bead so CSS can move them
    bb, bd = GEOM["bubble"], GEOM["bead"]
    inline = (f'<path class="mk-tub" d="{TUB}"/><g class="mk-bg"><circle class="mk-bubble" cx="{f(bb["cx"])}" cy="{f(bb["cy"])}" r="{f(bb["r"])}"/></g>'
              f'<g class="mk-dg"><circle class="mk-bead" cx="{f(bd["cx"])}" cy="{f(bd["cy"])}" r="{f(bd["r"])}"/></g>')
    html, k = re.subn(r'(<svg[^>]*class="[^"]*mark-anim[^"]*"[^>]*>).*?(</svg>)', lambda m: m.group(1) + inline + m.group(2), html, flags=re.S)
    print("inline animated marks:", k)
    html, n = re.subn(r'<symbol id="i-mark".*?</symbol>\s*<symbol id="i-glyph".*?</symbol>', sym, html, flags=re.S)
    assert n == 1, "header.html: could not find the #i-mark/#i-glyph symbols"
    hdr.write_text(html)

    print("tub    ", TUB[:60], "…", len(TUB), "chars")
    print("bubble ", BUBBLE)
    print("bead   ", BEAD)
    for p in sorted(out.iterdir()):
        print(f"{p.relative_to(ROOT)}  {p.stat().st_size:,} B")


if __name__ == "__main__":
    main()
