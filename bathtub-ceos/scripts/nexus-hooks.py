#!/usr/bin/env python3
"""Add Executive Nexus theme hooks to src/styles.css (idempotent).

Light-only surface values become CSS variables that fall back to the original
value, so the old look returns if src/nexus.css is removed:
  background: #fff                      -> var(--nx-card, #fff)
  background: rgb(255 255 255 / >=.5)   -> var(--nx-glass, ...)
  1px hairlines rgb(16 17 20 / <=.18)   -> var(--nx-hair, ...)
Lines for controls that sit on video or dark plates (slider thumbs, cursor,
switch knobs, avatars) are left alone.
"""
import re, pathlib, sys

P = pathlib.Path(__file__).resolve().parent.parent / "src" / "styles.css"
SKIP = ("slider-thumb", "range-thumb", "eps-sig", "cursor-", "ms-knob", "af-mini-av", "eps-home", "--nx-")

card = re.compile(r"(background(?:-color)?:\s*)(#fff\b|#ffffff\b|#FFF\b|white\b|#EEF0F4\b|#F4F5F7\b|#EEF1FF\b|#F2F2ED\b|#E7ECFF\b)(?=\s*[;}!])")
glass = re.compile(r"(background(?:-color)?:\s*)(rgb\((?:255 255 255|242 241 236) / \.(?:[5-9]\d?)\))(?=\s*[;}!])")
hair = re.compile(r"(border(?:-(?:top|bottom|left|right))?:\s*1(?:\.5)?px solid\s*)(rgb\(16 17 20 / \.(?:0\d|1[0-8]?)\))")
inset = re.compile(r"(inset 0 0 0 1(?:\.5)?px\s*)(rgb\(16 17 20 / \.(?:0\d|1[0-8]?)\))")

src = P.read_text()
out, n = [], 0
for line in src.splitlines(keepends=True):
    if not any(s in line for s in SKIP) or "--nx-" in line:
        new = card.sub(lambda m: f"{m[1]}var(--nx-card, {m[2]})", line) if "--nx-card" not in line else line
        new = glass.sub(lambda m: f"{m[1]}var(--nx-glass, {m[2]})", new) if "--nx-glass" not in new else new
        new = hair.sub(lambda m: f"{m[1]}var(--nx-hair, {m[2]})", new) if "--nx-hair" not in new else new
        new = inset.sub(lambda m: f"{m[1]}var(--nx-hair, {m[2]})", new)
        if new != line:
            n += 1
        line = new
    out.append(line)
P.write_text("".join(out))
print(f"hooked {n} lines")

# Ink-alpha text and hover borders: rgb(16 17 20 / a) -> rgb(var(--nx-ink, 16 17 20) / a)
ink = re.compile(r"((?:^|[;{\s])(?:color|border-color|-webkit-text-stroke-color|caret-color)\s*:\s*)rgb\(16 17 20 /")
src = P.read_text()
src2, k = ink.subn(lambda m: f"{m[1]}rgb(var(--nx-ink, 16 17 20) /", src)
src2 = src2.replace(".field::placeholder { color: rgb(16 17 20 /", ".field::placeholder { color: rgb(var(--nx-ink, 16 17 20) /")
P.write_text(src2)
print(f"ink hooks {k}")
