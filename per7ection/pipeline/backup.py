#!/usr/bin/env python3
"""Agent 01 - Brand Intelligence: read-only backup of the live PER7ECTION Shopify storefront.

Uses only public, unauthenticated storefront endpoints (the same data any shopper's
browser receives). Nothing on the store is modified.

Outputs (per7ection/backup/<UTC date>/):
  catalog/products.json, collections.json, collection_<handle>.json
  pages/<path>.html            raw HTML of every page linked from the homepage
  originals/<product>/<n>.<ext> full-resolution product photos (git-ignored)
  originals.sha256             checksums so a restore can be verified
  backup_manifest.json         what was saved, when, from where
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import pathlib
import re
import sys
import time
import urllib.request

BASE = "https://www.per7ection.us"
UA = "Mozilla/5.0 (compatible; P7-Backup/1.0)"
ROOT = pathlib.Path(__file__).resolve().parents[1]


def get(url: str, retries: int = 3) -> bytes:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception as exc:  # noqa: BLE001
            if attempt == retries - 1:
                raise
            print(f"  retry {url}: {exc}", file=sys.stderr)
            time.sleep(2 ** attempt)
    raise RuntimeError("unreachable")


def main() -> None:
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
    out = ROOT / "backup" / stamp
    (out / "catalog").mkdir(parents=True, exist_ok=True)
    (out / "pages").mkdir(exist_ok=True)
    (out / "originals").mkdir(exist_ok=True)
    manifest: dict = {"source": BASE, "taken_utc": dt.datetime.now(dt.timezone.utc).isoformat(), "files": []}

    products = json.loads(get(f"{BASE}/products.json?limit=250"))
    (out / "catalog/products.json").write_text(json.dumps(products, indent=2))
    collections = json.loads(get(f"{BASE}/collections.json?limit=250"))
    (out / "catalog/collections.json").write_text(json.dumps(collections, indent=2))
    for c in collections["collections"]:
        data = get(f"{BASE}/collections/{c['handle']}/products.json?limit=250")
        (out / f"catalog/collection_{c['handle']}.json").write_bytes(data)

    home = get(BASE + "/").decode("utf-8", "replace")
    paths = {"/"} | {
        p for p in re.findall(r'href="(/[^"#?]*)"', home)
        if not p.startswith(("/cdn", "/.well-known", "//", "/cart", "/account", "/search"))
    }
    for p in sorted(paths):
        name = "index" if p == "/" else p.strip("/").replace("/", "__")
        try:
            (out / "pages" / f"{name}.html").write_bytes(get(BASE + p))
        except Exception as exc:  # noqa: BLE001  (e.g. linked-but-404 size guide)
            manifest.setdefault("errors", []).append({"path": p, "error": str(exc)})

    sums = []
    for prod in products["products"]:
        d = out / "originals" / prod["handle"]
        d.mkdir(exist_ok=True)
        for i, img in enumerate(prod["images"]):
            src = img["src"].split("?")[0]
            ext = src.rsplit(".", 1)[-1].lower()
            dest = d / f"{i:02d}.{ext}"
            if not dest.exists():
                dest.write_bytes(get(src))
            sums.append(f"{hashlib.sha256(dest.read_bytes()).hexdigest()}  {dest.relative_to(out)}")
            manifest["files"].append({"product": prod["handle"], "position": i, "src": src,
                                      "local": str(dest.relative_to(out)), "width": img["width"],
                                      "height": img["height"], "image_id": img["id"],
                                      "variant_ids": img.get("variant_ids", [])})
    (out / "originals.sha256").write_text("\n".join(sums) + "\n")
    (out / "backup_manifest.json").write_text(json.dumps(manifest, indent=2))
    latest = ROOT / "backup" / "LATEST"
    latest.write_text(stamp + "\n")
    print(f"backup -> {out}  ({len(manifest['files'])} images, {len(paths)} pages)")


if __name__ == "__main__":
    main()
