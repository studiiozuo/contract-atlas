#!/usr/bin/env python3
"""BATHTUB CEOs — "Tub Type", the theme's own typography system.

Three roles, three open-source (SIL OFL 1.1, no Reserved Font Names) families,
re-cut for this site with fontTools:

  Tub Display  ← Unbounded (variable)      headlines, wordmark, numerals
  Tub Sans     ← Geist (variable)          UI and body copy
  Tub Mono     ← Geist Mono (variable)     data, labels, status chips, the ticker

Brand v2 "future" faces, from 1001fonts.com (SIL OFL 1.1, with Reserved Font
Names). They carry Reserved Font Names, so they are NOT subset or modified:
only re-wrapped as WOFF2 (format change only) and served under their own names.

  Orbitron 700/900  ← design-system/fonts-src/orbitron-*.ttf   headlines, numerals
  Michroma 400      ← design-system/fonts-src/michroma.ttf     short wide labels

What this script does
  1. Subsets each font to the characters the site actually needs (Latin-1 +
     typographic punctuation + every character found in the page/JS sources).
  2. Clamps each variable font's weight axis to the range the design uses, so
     the browser downloads less outline data.
  3. Writes WOFF2 files to preview/assets/fonts/ with the OFL licence texts.
  4. Generates src/type.css: @font-face rules, a fluid modular type scale
     (360 px → 1440 px viewports; ratio 1.2 → 1.25) and the role tokens.

Usage:  python3 scripts/build-type.py           (needs: fonttools, brotli)
"""
import re
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
NM = ROOT / "node_modules"
OUT = ROOT / "preview/assets/fonts"
CSS = ROOT / "src/type.css"

FONTS = [
    # css family,   file stem,           source,                                                                     weight axis clamp
    ("Tub Display", "tub-display",       NM / "@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2",   (400, 800), "normal"),
    ("Tub Sans",    "tub-sans",          NM / "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",           (300, 700), "normal"),
    ("Tub Brand",   "tub-brand",         NM / "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",           (800, 900), "normal"),
    ("Tub Mono",    "tub-mono",          NM / "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2", (400, 600), "normal"),
]
LICENSES = {
    "Unbounded": NM / "@fontsource-variable/unbounded/LICENSE",
    "Geist": NM / "@fontsource-variable/geist/LICENSE",
    "Geist-Mono": NM / "@fontsource-variable/geist-mono/LICENSE",
}
SRC = ROOT / "design-system/fonts-src"
STATIC = [
    # css family,  file stem,         source,                       weight
    ("Orbitron",   "orbitron-700",    SRC / "orbitron-bold.ttf",    700),
    ("Orbitron",   "orbitron-900",    SRC / "orbitron-black.ttf",   900),
    ("Michroma",   "michroma-400",    SRC / "michroma.ttf",         400),
]
STATIC_LICENSES = {"Orbitron": SRC / "OFL-orbitron.txt", "Michroma": SRC / "OFL-michroma.txt"}
FEATURES = ["kern", "liga", "calt", "clig", "case", "tnum", "lnum", "pnum", "ss01", "ss02", "zero", "frac", "sups", "mark", "mkmk", "ccmp", "locl"]

# --- Character set -------------------------------------------------------
BASE = set(range(0x20, 0x7F)) | set(range(0xA0, 0x100))
BASE |= {0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x2032, 0x2033,
         0x2039, 0x203A, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2197, 0x2212, 0x00D7, 0x2715, 0x2713}


def site_chars():
    """Every non-ASCII character used in pages, partials and scripts."""
    found = set()
    for pat in ("src/**/*.html", "preview/assets/js/*.js", "wordpress/**/*.php"):
        for p in ROOT.glob(pat):
            if "assets/js" in str(p) and "/themes/" in str(p):
                continue
            found |= {ord(c) for c in p.read_text(errors="ignore") if ord(c) > 0x7F}
    return found


def build_font(src, wght, unicodes):
    font = TTFont(src, lazy=False)
    font.ensureDecompiled()
    if wght and "fvar" in font:
        instantiateVariableFont(font, {"wght": wght}, inplace=True)
    if "gvar" in font:  # instancer can drop gvar entries for empty glyphs (e.g. soft hyphen); restore as no-ops
        gv = font["gvar"].variations
        for g in font.getGlyphOrder():
            gv.setdefault(g, [])
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = FEATURES
    opts.name_IDs = ["*"]          # keep copyright / licence name records
    opts.notdef_outline = True
    opts.hinting = False           # variable webfonts: unhinted is smaller and renders fine on modern OSes
    opts.desubroutinize = True
    sub = subset.Subsetter(opts)
    have = set(font.getBestCmap())
    sub.populate(unicodes=sorted(unicodes & have))
    sub.subset(font)
    return font, len(unicodes & have), len(unicodes - have)


# --- Fluid type scale ----------------------------------------------------
VMIN, VMAX = 360, 1440
BASE_MIN, BASE_MAX = 17, 18.5
R_MIN, R_MAX = 1.2, 1.25


def clamp(step):
    lo = BASE_MIN * R_MIN ** step
    hi = BASE_MAX * R_MAX ** step
    slope = (hi - lo) / (VMAX - VMIN)
    inter = lo - slope * VMIN
    a, b = sorted((lo, hi))
    return f"clamp({a / 16:.4f}rem, {inter / 16:.4f}rem + {slope * 100:.4f}vw, {b / 16:.4f}rem)"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in [*OUT.glob("tub-*.woff2"), *OUT.glob("orbitron-*.woff2"), *OUT.glob("michroma-*.woff2")]:  # artwork fonts (Anton, JetBrains Mono, Space Grotesk) are left alone
        old.unlink()
    chars = BASE | site_chars()
    faces = []
    print(f"charset: {len(chars)} code points")
    for fam, stem, src, wght, style in FONTS:
        # the brand face only sets the wordmark: ASCII is plenty
        font, n, miss = build_font(src, wght, set(range(0x20, 0x7F)) if stem == "tub-brand" else chars)
        dest = OUT / f"{stem}.woff2"
        font.save(dest)
        rng = f"{wght[0]} {wght[1]}" if wght else "400"
        faces.append(f'@font-face {{ font-family: "{fam}"; src: url("fonts/{stem}.woff2") format("woff2"); '
                     f"font-weight: {rng}; font-style: {style}; font-display: swap; }}")
        print(f"  {stem:18} {src.stat().st_size:>8,} B → {dest.stat().st_size:>7,} B   {n} glyphs mapped, {miss} not in font")
    for fam, stem, src, w in STATIC:
        font = TTFont(src)
        font.flavor = "woff2"       # format change only: no subsetting, names untouched (OFL Reserved Font Name)
        dest = OUT / f"{stem}.woff2"
        font.save(dest)
        faces.append(f'@font-face {{ font-family: "{fam}"; src: url("fonts/{stem}.woff2") format("woff2"); '
                     f"font-weight: {w}; font-style: normal; font-display: swap; }}")
        print(f"  {stem:18} {src.stat().st_size:>8,} B → {dest.stat().st_size:>7,} B   unmodified (WOFF2 wrap)")
    lic = OUT / "LICENSES.txt"
    lic.write_text("Fonts in this folder are subset/axis-clamped builds made by scripts/build-type.py.\n"
                   "Tub Display = Unbounded · Tub Sans = Geist · Tub Mono = Geist Mono\n"
                   "All are licensed under the SIL Open Font License 1.1; full texts follow.\n\n" +
                   "\n\n".join(f"===== {k} =====\n{v.read_text()}" for k, v in {**LICENSES, **STATIC_LICENSES}.items()))

    steps = "\n".join(f"  --step-{s if s >= 0 else 'n' + str(-s)}: {clamp(s)};" for s in range(-2, 9))
    CSS.write_text(f"""/* ==========================================================================
   Tub Type — generated by scripts/build-type.py. Do not edit by hand.
   Fluid modular scale: {BASE_MIN}px × {R_MIN} at {VMIN}px  →  {BASE_MAX}px × {R_MAX} at {VMAX}px.
   ========================================================================== */
{chr(10).join(faces)}

:root {{
{steps}
  /* Size-specific tracking for the display face (Orbitron is already wide: keep it near zero) */
  --track-display-s: 0.01em;
  --track-display-m: 0em;
  --track-display-l: -0.01em;
}}
""")
    print(f"wrote {CSS.relative_to(ROOT)} and {lic.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
