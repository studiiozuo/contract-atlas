"""Manual workflow: founder-verified rows from inputs/investors.csv and inputs/competitors.csv."""
from __future__ import annotations

import csv
from pathlib import Path

from .net import SourceError

KINDS = {"angel-group", "vc", "accelerator", "crowdfunding", "grant", "strategic"}
CATS = {"tee", "hoodie", "cap", "robe", "other"}


def _list(v: str) -> list[str]:
    return [x.strip().lower() for x in (v or "").replace(",", ";").split(";") if x.strip()]


def _num(v: str):
    try:
        return float(v.replace("$", "").replace(",", "")) if v and v.strip() else None
    except ValueError:
        return None


def _rows(path: Path) -> list[dict]:
    if not path.exists():
        raise SourceError("needs_config", f"{path.name} not found")
    with path.open(newline="", encoding="utf-8") as fh:
        return [r for r in csv.DictReader(fh) if any((v or "").strip() for v in r.values())]


def investors(path: Path, log) -> list[dict]:
    out = []
    for i, r in enumerate(_rows(path), 2):
        name = (r.get("name") or "").strip()
        if not name:
            log(f"  {path.name}:{i} skipped (no name)")
            continue
        kind = (r.get("kind") or "").strip().lower()
        out.append({
            "id": f"inv-{i}", "name": name, "kind": kind if kind in KINDS else "other",
            "stages": _list(r.get("stages")), "check_min_usd": _num(r.get("check_min_usd", "")), "check_max_usd": _num(r.get("check_max_usd", "")),
            "focus": _list(r.get("focus")), "geo": [g.upper() if len(g) == 2 else g for g in _list(r.get("geo"))],
            "source_url": (r.get("source_url") or "").strip() or None, "verified_on": (r.get("verified_on") or "").strip() or None,
            "warm_intro": (r.get("warm_intro") or "").strip().lower() in ("yes", "y", "true", "1"),
            "notes": (r.get("notes") or "").strip(), "source": "manual", "verified": bool((r.get("source_url") or "").strip()),
        })
    log(f"  {path.name}: {len(out)} leads")
    return out


def competitors(path: Path, log) -> list[dict]:
    out = []
    for i, r in enumerate(_rows(path), 2):
        price = _num(r.get("price_usd", ""))
        if not (r.get("brand") or "").strip() or price is None:
            log(f"  {path.name}:{i} skipped (needs brand and price)")
            continue
        cat = (r.get("category") or "").strip().lower()
        out.append({
            "brand": r["brand"].strip(), "domain": (r.get("domain") or "").strip() or None, "product": (r.get("product") or "").strip(),
            "category": cat if cat in CATS else "other", "price_usd": price, "compare_at_usd": _num(r.get("compare_at_usd", "")),
            "available": {"yes": True, "no": False}.get((r.get("available") or "").strip().lower()),
            "launched": None, "url": (r.get("url") or "").strip() or None,
            "source": "manual", "verified": bool((r.get("url") or "").strip()), "captured_on": (r.get("captured_on") or "").strip() or None,
        })
    log(f"  {path.name}: {len(out)} products")
    return out
