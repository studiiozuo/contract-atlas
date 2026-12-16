#!/usr/bin/env python3
"""Compress raw scene renders (backup/renders-raw) into responsive WebP/AVIF in app/assets/renders and
append them to docs/assets_manifest.json with origin + licence + cost."""
import json, pathlib, hashlib
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW, OUT = ROOT / "backup/renders-raw", ROOT / "app/assets/renders"
OUT.mkdir(parents=True, exist_ok=True)
man_p = ROOT / "docs/assets_manifest.json"; man = json.loads(man_p.read_text())
man["assets"] = [a for a in man["assets"] if not a["key"].startswith("render/")]
for f in sorted(RAW.glob("*.png")):
    im = Image.open(f).convert("RGB"); derivs = {}
    widths = (480, 720) if f.stem.startswith("mobile") else (960, 1600)
    for w in widths:
        r = im.copy(); r.thumbnail((w, w * 4), Image.LANCZOS)
        for fmt, q in (("webp", 78), ("avif", 55)):
            p = OUT / f"{f.stem}-{w}.{fmt}"; r.save(p, fmt.upper(), quality=q); derivs[f"{fmt}_{w}"] = f"assets/renders/{p.name}"
    man["assets"].append({"key": f"render/{f.stem}", "kind": "environment-render", "origin": "real-time render of the procedural Three.js scene (pipeline/render_scenes.mjs)",
                          "license": "CC0-1.0 (original work; product imagery inside the scene is PER7ECTION-owned photography)",
                          "cost_usd": 0, "original_sha256": hashlib.sha256(f.read_bytes()).hexdigest(), "derivatives": derivs})
man["total_generation_cost_usd"] = sum(a.get("cost_usd", 0) for a in man["assets"])
man_p.write_text(json.dumps(man, indent=1))
print("renders:", len(list(RAW.glob('*.png'))), "| total cost $", man["total_generation_cost_usd"])
