"""Builds one-time import plugin ZIPs for Season 1 episodes.

usage: python3 pack.py <media_dir> <out_dir> <n> [<n> ...]
       python3 pack.py --poster-only <media_dir> <out_dir> <n> [<n> ...]
  (--poster-only ships just epN-poster.jpg and replaces that episode's poster)
media_dir holds epN.mp4 and epN-poster.jpg (web-encoded, faststart).
Each run makes one ZIP holding the listed episodes, with the videos as
opaque .bin files under a random folder name. Videos never go into git.
"""
import json
import os
import secrets
import sys
import zipfile

here = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
poster_only = args[:1] == ["--poster-only"]
if poster_only:
    args = args[1:]
media, out, nums = args[0], args[1], [int(x) for x in args[2:]]
eps = {e["n"]: e for e in json.load(open(os.path.join(here, "episodes.json")))}
slug = "bc-episode-import"
manifest, files = [], []
for n in nums:
    e = eps[n]
    pos = secrets.token_hex(6) + ".jpg"
    if poster_only:
        files.append((os.path.join(media, f"{e['src']}-poster.jpg"), pos))
        manifest.append({"n": n, "poster_only": True, "poster": pos, "alt": e.get("poster_alt") or f"BATHTUB CEOs Season 1, Episode {n}: {e['title']}"})
        continue
    vid = secrets.token_hex(12) + ".bin"
    files += [(os.path.join(media, f"{e['src']}.mp4"), vid), (os.path.join(media, f"{e['src']}-poster.jpg"), pos)]
    manifest.append({k: e[k] for k in ("n", "title", "summary", "minutes", "free")} | {"video": vid, "poster": pos})
os.makedirs(out, exist_ok=True)
zpath = os.path.join(out, f"{slug}-{'poster-' if poster_only else ''}e{'-'.join(map(str, nums))}.zip")
with zipfile.ZipFile(zpath, "w", zipfile.ZIP_STORED) as z:
    z.write(os.path.join(here, f"{slug}.php"), f"{slug}/{slug}.php")
    z.writestr(f"{slug}/manifest.json", json.dumps(manifest, indent=1))
    z.writestr(f"{slug}/payload/index.php", "<?php\n// Silence.\n")
    for src, name in files:
        z.write(src, f"{slug}/payload/{name}")
print(zpath, os.path.getsize(zpath))
