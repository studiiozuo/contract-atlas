#!/usr/bin/env python3
"""Zip the built theme and plugin for upload (Appearance → Themes → Upload,
Plugins → Add New → Upload). Run `npm run build` first.

Writes dist/bathtub-ceos-theme.zip and dist/bathtub-ceos-core.zip.
Nothing is uploaded or deployed by this script."""
import os, zipfile, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(os.path.join(root, "dist"), exist_ok=True)
for src, name in (("wordpress/themes/bathtub-ceos", "bathtub-ceos-theme.zip"), ("wordpress/plugins/bathtub-ceos-core", "bathtub-ceos-core.zip")):
    base = os.path.join(root, src)
    if not os.path.exists(os.path.join(base, "assets" if "themes" in src else "data/artwork")):
        sys.exit(f"{src} is not built — run `npm run build` first")
    out = os.path.join(root, "dist", name)
    folder = os.path.basename(src)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for d, _, files in os.walk(base):
            for f in sorted(files):
                if f.startswith(".") or f.endswith(".map"):
                    continue
                p = os.path.join(d, f)
                z.write(p, os.path.join(folder, os.path.relpath(p, base)))
    print(f"wrote dist/{name} ({os.path.getsize(out)//1024} KB)")
