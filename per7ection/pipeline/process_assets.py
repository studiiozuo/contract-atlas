#!/usr/bin/env python3
"""Agent 04 - Python & 3D Engineer: turn the backup into an optimized, licensed asset library.

Steps
  1. classify every product photo  -> packshot | lifestyle | sizechart
  2. perceptual-hash duplicate detection (dHash, Hamming <= 4)
  3. responsive WebP + AVIF at 480/960/1600 px (never upscaled), plus a 1024 px
     texture for Three.js and a 24 px LQIP placeholder inlined as base64
  4. colour palette extraction per product (simple k-means in numpy)
  5. procedural CC0 material textures (concrete, brushed aluminium, steel, smoked glass)
  6. catalog.json for the frontend + assets_manifest.json (origin, licence, cost)

Originals are never modified: they stay in backup/<date>/originals.
Background removal: implemented (remove_white_bg) but OFF by default, because the
PER7ECTION asterisk print crosses the hood silhouette and a flood-fill cut clips it.
That would misrepresent the logo, which the brief forbids. Enable per asset only after a
visual check via BG_REMOVAL_APPROVED.
"""
from __future__ import annotations

import base64
import datetime as dt
import hashlib
import io
import json
import pathlib
import re
import html
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[1]
STAMP = (ROOT / "backup" / "LATEST").read_text().strip()
BACKUP = ROOT / "backup" / STAMP
OUT = ROOT / "app" / "assets"
SIZES = (480, 960, 1600)
BG_REMOVAL_APPROVED: set[str] = set()  # e.g. {"per87ection-signature-nylon-shorts/00"}


# ---------- helpers ----------
def dhash(im: Image.Image, n: int = 8) -> int:
    g = np.asarray(im.convert("L").resize((n + 1, n), Image.LANCZOS), dtype=np.int16)
    bits = (g[:, 1:] > g[:, :-1]).flatten()
    return int("".join("1" if b else "0" for b in bits), 2)


def classify(im: Image.Image) -> str:
    a = np.asarray(im.convert("RGB").resize((200, 266)), dtype=np.int16)
    white = (a.min(2) >= 240).mean()
    if white > 0.80:
        return "sizechart"
    if white > 0.35:
        return "packshot"
    return "lifestyle"


def palette(im: Image.Image, k: int = 5) -> list[str]:
    a = np.asarray(im.convert("RGB").resize((120, 160)), dtype=np.float32).reshape(-1, 3)
    a = a[a.min(1) < 240]  # ignore studio white
    if len(a) < k:
        return []
    rng = np.random.default_rng(7)
    c = a[rng.choice(len(a), k, replace=False)]
    for _ in range(15):
        lab = ((a[:, None] - c[None]) ** 2).sum(2).argmin(1)
        c = np.array([a[lab == i].mean(0) if (lab == i).any() else c[i] for i in range(k)])
    counts = np.bincount(lab, minlength=k)
    return ["#%02x%02x%02x" % tuple(int(v) for v in c[i]) for i in counts.argsort()[::-1]]


def remove_white_bg(im: Image.Image, thr: int = 246) -> Image.Image:
    a = np.asarray(im.convert("RGB")).astype(int)
    h, w, _ = a.shape
    white = a.min(2) >= thr
    bg = np.zeros((h, w), bool)
    q = deque((y, x) for y in (0, h - 1) for x in range(w) if white[y, x])
    q.extend((y, x) for x in (0, w - 1) for y in range(h) if white[y, x])
    for y, x in q:
        bg[y, x] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < h and 0 <= nx < w and white[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))
    out = im.convert("RGBA")
    out.putalpha(Image.fromarray((~bg * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.2)))
    return out


def save_variants(im: Image.Image, key: str) -> dict:
    im = im.convert("RGB")
    rec = {"w": im.width, "h": im.height, "webp": {}, "avif": {}}
    for s in SIZES:
        if s > im.width and s != SIZES[0]:
            continue
        r = im.copy()
        r.thumbnail((s, s * 4), Image.LANCZOS)
        p = OUT / "img" / f"{key}-{s}"
        p.parent.mkdir(parents=True, exist_ok=True)
        r.save(f"{p}.webp", "WEBP", quality=80, method=6)
        r.save(f"{p}.avif", "AVIF", quality=58, speed=6)
        rec["webp"][s] = f"assets/img/{key}-{s}.webp"
        rec["avif"][s] = f"assets/img/{key}-{s}.avif"
    t = im.copy()
    t.thumbnail((1024, 1024), Image.LANCZOS)
    tp = OUT / "tex" / f"{key}.webp"
    tp.parent.mkdir(parents=True, exist_ok=True)
    t.save(tp, "WEBP", quality=78)
    rec["texture"] = f"assets/tex/{key}.webp"
    lq = im.copy()
    lq.thumbnail((24, 24))
    buf = io.BytesIO()
    lq.save(buf, "WEBP", quality=40)
    rec["lqip"] = "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()
    return rec


# ---------- procedural CC0 materials ----------
def fbm(h: int, w: int, octaves: int = 6, seed: int = 1, start: int = 2) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        cells = 2 ** (o + start)
        g = rng.random((cells + 1, cells + 1)).astype(np.float32)
        img = Image.fromarray((g * 255).astype("uint8")).resize((w, h), Image.BICUBIC)
        acc += amp * np.asarray(img, np.float32) / 255
        tot += amp
        amp *= 0.55
    return acc / tot


def materials() -> list[dict]:
    d = OUT / "materials"
    d.mkdir(parents=True, exist_ok=True)
    n = 1024
    rng = np.random.default_rng(42)
    made = []

    # Board-formed brutalist concrete: fine aggregate grain, low-contrast large variation,
    # faint vertical board grain and horizontal formwork seams, tiny air pores
    grain = fbm(n, n, 5, 3, start=5)                    # fine, high-frequency
    broad = fbm(n, n, 3, 4, start=1)                    # very soft large-scale tone shifts
    boards = np.asarray(Image.fromarray((rng.random((1, n)) * 255).astype("uint8")).resize((n, n), Image.BICUBIC), np.float32) / 255
    pores = (rng.random((n, n)) > 0.9985).astype(np.float32)
    pores = np.asarray(Image.fromarray((pores * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.9)), np.float32) / 255
    seams = np.zeros((n, n), np.float32)
    for y in range(0, n, n // 4):
        seams[y:y + 2] = 0.06
    c = 0.46 + (grain - 0.5) * 0.16 + (broad - 0.5) * 0.08 + (boards - 0.5) * 0.03 - pores * 0.35 - seams
    rgb = np.stack([c * 0.99, c * 0.975, c * 0.95], 2)
    made.append(("concrete", rgb))

    # Brushed aluminium: anisotropic horizontal streaks
    streak = rng.random((n, 1)).astype(np.float32) * 0.5 + rng.random((n, n)).astype(np.float32) * 0.08
    streak = np.asarray(Image.fromarray((streak.repeat(1, 1) * 255).clip(0, 255).astype("uint8")).filter(ImageFilter.BoxBlur(0)), np.float32) / 255
    alu = 0.62 + (streak - 0.3) * 0.25 + (fbm(n, n, 3, 9) - 0.5) * 0.06
    made.append(("brushed_aluminium", np.stack([alu, alu * 1.01, alu * 1.03], 2)))

    # Blackened industrial steel: dark, mottled mill scale
    st = 0.13 + (fbm(n, n, 6, 21) - 0.5) * 0.10 + (rng.random((n, n)) - 0.5) * 0.02
    made.append(("black_steel", np.stack([st, st, st * 1.04], 2)))

    # Smoked glass: near-black with soft vertical gradient and faint smudges
    yy = np.linspace(0, 1, n, dtype=np.float32)[:, None]
    gl = 0.06 + yy * 0.05 + (fbm(n, n, 4, 33) - 0.5) * 0.03
    made.append(("smoked_glass", np.stack([gl, gl * 1.02, gl * 1.05], 2)))

    for name, arr in made:
        img = Image.fromarray((arr.clip(0, 1) * 255).astype("uint8"))
        p = d / f"{name}.webp"
        img.save(p, "WEBP", quality=82)
        img.resize((512, 512), Image.LANCZOS).save(d / f"{name}-512.webp", "WEBP", quality=80)
    return [{"key": f"material/{m[0]}", "path": f"assets/materials/{m[0]}.webp", "origin": "procedural (pipeline/process_assets.py, numpy)",
             "license": "CC0-1.0 (generated in-house)", "cost_usd": 0} for m in made]


# ---------- main ----------
def text_of(html_str: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", html_str or ""))).strip()


def main() -> None:
    products = json.loads((BACKUP / "catalog/products.json").read_text())["products"]
    bmf = json.loads((BACKUP / "backup_manifest.json").read_text())
    collections = json.loads((BACKUP / "catalog/collections.json").read_text())["collections"]
    members = {}
    for c in collections:
        f = BACKUP / f"catalog/collection_{c['handle']}.json"
        members[c["handle"]] = [p["handle"] for p in json.loads(f.read_text())["products"]]

    manifest, hashes, catalog = [], {}, {"generated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
                                          "source": "https://www.per7ection.us (public storefront JSON)",
                                          "currency": "USD", "products": [], "collections": []}
    for p in products:
        imgs = []
        all_px = []
        for f in [x for x in bmf["files"] if x["product"] == p["handle"]]:
            src = BACKUP / f["local"]
            im = Image.open(src)
            im.load()
            key = f"{p['handle']}/{f['position']:02d}"
            h = dhash(im)
            mean = np.asarray(im.convert("RGB").resize((32, 32)), np.float32).reshape(-1, 3).mean(0)
            kind = classify(im)
            # same structure AND same colour; size charts are text-on-white and all hash alike
            dup = None if kind == "sizechart" else next(
                (k for k, (v, m) in hashes.items() if bin(v ^ h).count("1") <= 4 and np.abs(m - mean).max() < 12), None)
            hashes[key] = (h, mean)
            rec = save_variants(remove_white_bg(im) if key in BG_REMOVAL_APPROVED else im, key)
            rec.update({"key": key, "kind": kind, "alt": f"{p['title']} - {kind} photo {f['position'] + 1}",
                        "duplicate_of": dup, "shopify_image_id": f["image_id"], "variant_ids": f["variant_ids"]})
            imgs.append(rec)
            if kind == "packshot":
                all_px.append(im)
            manifest.append({"key": key, "origin": "brand-owned product photography (Shopify CDN)", "source_url": f["src"],
                             "original_sha256": hashlib.sha256(src.read_bytes()).hexdigest(),
                             "license": "Owned by PER7ECTION - used on PER7ECTION's own storefront", "cost_usd": 0,
                             "kind": kind, "duplicate_of": dup, "derivatives": rec["webp"] | {f"avif_{k}": v for k, v in rec["avif"].items()}})
        title = p["title"]
        colour = "Pink" if "Pink" in title else ("Black" if "Black" in title else None)
        catalog["products"].append({
            "id": p["id"], "handle": p["handle"], "title": title,
            "short": re.sub(r'^PER7ECTION\s+|\s*-\s*(Pink|Black)$', "", title).replace('"', ""),
            "colorway": colour,
            "description": text_of(p["body_html"]),
            "url": f"https://www.per7ection.us/products/{p['handle']}",
            "options": [o["name"] for o in p["options"]],
            "variants": [{"id": v["id"], "title": v["title"], "price": v["price"], "compare_at_price": v["compare_at_price"],
                          "available": v["available"], "sku": v.get("sku")} for v in p["variants"]],
            "price": min(float(v["price"]) for v in p["variants"]),
            "palette": palette(all_px[0]) if all_px else [],
            "images": imgs,
            "collections": [h for h, m in members.items() if p["handle"] in m],
        })
    for c in collections:
        if members[c["handle"]]:
            catalog["collections"].append({"handle": c["handle"], "title": html.unescape(c["title"]),
                                           "products": members[c["handle"]], "description": text_of(c.get("description", ""))})
    manifest += materials()
    (OUT / "catalog.json").write_text(json.dumps(catalog, indent=1))
    (ROOT / "docs" / "assets_manifest.json").write_text(json.dumps({"generated_utc": catalog["generated_utc"],
                                                                     "total_generation_cost_usd": sum(m["cost_usd"] for m in manifest),
                                                                     "assets": manifest}, indent=1))
    kinds = {}
    for m in manifest:
        kinds[m.get("kind", "material")] = kinds.get(m.get("kind", "material"), 0) + 1
    print("assets:", kinds, "| duplicates:", [m["key"] for m in manifest if m.get("duplicate_of")])


if __name__ == "__main__":
    main()
