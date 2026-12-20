"""Golden Hour makeover: swaps the Executive Nexus palette (obsidian, crimson,
electric blue, holographic cyan) for colours taken from the Season 1 episode
frames (dusk penthouse, sunset coral, Accept-button gold, phone-screen teal).

usage: python3 scripts/golden-hour-palette.py FILE [FILE ...]
Rewrites hex colours and their `r g b` / `r, g, b` triplets in place.
Run once per file; running it again is harmless (no old colours left).
"""
import re
import sys

HEX = {
    "080B12": "0F0B09", "05070C": "0A0705", "0B0F17": "120E0B", "10151F": "17120F",
    "11151E": "18120F", "121722": "1A1411", "171D2A": "1F1814", "1A1F29": "221B17",
    "1B2230": "241C18", "1F2532": "2A211C", "252B36": "2E2622", "3A4250": "463A33",
    "A1AABB": "B9AB9D", "C8D1E0": "E4D7C9", "E9F1FF": "F7EEE4",
    "FF174D": "FF7A45", "FF5A80": "FF9A6B", "FF7D9A": "FFAC85",
    "247BFF": "E7B65E", "1A62D6": "C4953F", "1557C8": "A97C2E", "2A7FFF": "EDC274",
    "3B8BFF": "F2CB7E", "7FB2FF": "F4D89D", "8DB8FF": "F6DFAE",
    "64E5FF": "4FE0BD",
    "5E9BFF": "F0C878", "8C96A8": "A6978A", "EEF3FB": "FBF3E6", "B4BFD1": "D4C1A6",
    "F4F8FF": "FFF8EE", "C9D2E0": "E6D2B5", "1E44E6": "8A6424",
    "121826": "1A1410", "141924": "1B1511", "161B26": "1C1612", "161C29": "1D1713",
    "232A37": "2D241F", "2B3240": "362B25", "2C333F": "372C26", "6FA8FF": "F0C470",
    "8E99AD": "A89786", "AEB8C9": "C9B8A4", "C6CEDB": "DDCDB8", "DCE4F2": "EFE3D2",
    "1E2430": "261D18", "0E121B": "140F0C", "283040": "3A2C24",
    # second pass: the original cobalt brand accent and its tints
    "3154FF": "E7B65E", "7C93FF": "F0CF8A", "A9B9FF": "F3DDA8", "EEF1FF": "F6EEE0",
    "141E50": "3A2A14", "101840": "2E2110",
}


def trip(h):
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def swap(text):
    for old, new in HEX.items():
        text = re.sub(rf"#{old}\b", "#" + new, text, flags=re.I)
        text = re.sub(rf"0x{old}\b", "0x" + new.lower(), text, flags=re.I)
        (a, b, c), (x, y, z) = trip(old), trip(new)
        text = re.sub(rf"\b{a} {b} {c}\b", f"{x} {y} {z}", text)
        text = re.sub(rf"\b{a}, ?{b}, ?{c}\b", f"{x}, {y}, {z}", text)
    return text


for path in sys.argv[1:]:
    src = open(path, encoding="utf-8").read()
    out = swap(src)
    if out != src:
        open(path, "w", encoding="utf-8").write(out)
        print("updated", path)
