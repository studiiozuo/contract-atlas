"""Scoring and analysis. Every number produced here is an ESTIMATE and is labelled so.

Investor fit (0-100) = stage 30 + cheque 25 + focus 30 + geography 5 + warm intro 10.
  cheque: full marks when their range covers the ideal single cheque (10-25% of the round),
          15 when it only overlaps 4-60% of the round, 5 otherwise, 10 when unknown.
  focus:  core tags (target.core_focus) count 2, other target tags 1; 5 points of match = full marks.
Competitor overlap (0-100) = shared categories 50 + price proximity in those categories 50.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from statistics import median

HIGH_FIT = 80
WEIGHTS = {"stage": 30, "cheque": 25, "focus": 30, "geo": 5, "intro": 10}
STALE_DAYS = 180
FOCUS_ALIASES = {"d2c": "dtc", "direct-to-consumer": "dtc", "fashion": "apparel", "clothing": "apparel", "creator": "creator economy",
                 "creators": "creator economy", "artificial intelligence": "ai", "e-commerce": "commerce", "ecommerce": "commerce", "retail": "consumer"}


def _today() -> date:
    return date.today()


def investor_fit(inv: dict, target: dict) -> dict:
    t_st = set(target["stages"])
    st = set(inv.get("stages") or [])
    stage = WEIGHTS["stage"] if st & t_st else (WEIGHTS["stage"] * 0.3 if not st else 0)

    raise_usd = target["raise_usd"]
    lo, hi = inv.get("check_min_usd"), inv.get("check_max_usd")
    if lo is None and hi is None:
        cheque = WEIGHTS["cheque"] * 0.4                      # unknown: partial credit, flagged
    else:
        lo = lo or 0
        hi = hi or lo
        overlaps = lambda a, b: lo <= raise_usd * b and hi >= raise_usd * a
        cheque = WEIGHTS["cheque"] if overlaps(0.10, 0.25) else WEIGHTS["cheque"] * 0.6 if overlaps(0.04, 0.6) else WEIGHTS["cheque"] * 0.2

    t_focus = set(target["focus"])
    focus_tags = {FOCUS_ALIASES.get(f, f) for f in inv.get("focus") or []}
    core = set(target.get("core_focus", []))
    points = sum(2 if f in core else 1 for f in focus_tags & t_focus)
    focus = WEIGHTS["focus"] * min(1, points / 5)

    t_geo = {g.lower() for g in target["geo"]}
    geo = WEIGHTS["geo"] if ({g.lower() for g in inv.get("geo") or []} & t_geo or not inv.get("geo")) else 0
    intro = WEIGHTS["intro"] if inv.get("warm_intro") else 0

    flags = []
    if lo is None and hi is None and inv.get("check_min_usd") is None:
        flags.append("cheque size unknown")
    v = inv.get("verified_on")
    try:
        if not v or (_today() - date.fromisoformat(v)).days > STALE_DAYS:
            flags.append("re-verify: last checked over 6 months ago" if v else "not verified: no date")
    except ValueError:
        flags.append("not verified: bad date")
    if not inv.get("source_url"):
        flags.append("no source link")
    parts = {"stage": stage, "cheque": cheque, "focus": focus, "geo": geo, "intro": intro}
    return {"score": round(sum(parts.values())), "parts": {k: round(v, 1) for k, v in parts.items()}, "flags": flags,
            "matched_focus": sorted(focus_tags & t_focus), "estimate": True}


def catalog_prices(catalog: dict) -> dict[str, float]:
    by: dict[str, list[float]] = {}
    for p in catalog.get("products", []):
        by.setdefault(p["type"], []).append(float(p["price"]))
    return {k: median(v) for k, v in by.items()}


def _q(vals: list[float], q: float) -> float:
    s = sorted(vals)
    if len(s) == 1:
        return s[0]
    k = (len(s) - 1) * q
    f = int(k)
    return s[f] + (s[min(f + 1, len(s) - 1)] - s[f]) * (k - f)


def market(products: list[dict], ours: dict[str, float]) -> dict:
    bands = {}
    for cat in ("tee", "hoodie", "cap", "robe"):
        vals = [p["price_usd"] for p in products if p["category"] == cat]
        if not vals:
            bands[cat] = {"count": 0, "ours": ours.get(cat)}
            continue
        o = ours.get(cat)
        bands[cat] = {"count": len(vals), "min": min(vals), "p25": round(_q(vals, .25), 2), "median": round(median(vals), 2),
                      "p75": round(_q(vals, .75), 2), "max": max(vals), "ours": o,
                      "ours_percentile": round(100 * sum(v <= o for v in vals) / len(vals)) if o is not None else None,
                      "points": [{"brand": p["brand"], "price": p["price_usd"]} for p in products if p["category"] == cat][:400]}
    return {"bands": bands, "estimate": False, "note": "Prices as listed on public stores on the capture date; currency assumed USD."}


def brands(products: list[dict], ours: dict[str, float]) -> list[dict]:
    out = []
    cutoff = (_today() - timedelta(days=30)).isoformat()
    by: dict[str, list[dict]] = {}
    for p in products:
        by.setdefault(p["brand"], []).append(p)
    our_cats = set(ours)
    for b, items in by.items():
        cats: dict[str, list[float]] = {}
        for p in items:
            cats.setdefault(p["category"], []).append(p["price_usd"])
        shared = [c for c in cats if c in our_cats]
        cat_part = 50 * len(shared) / max(1, len(our_cats))
        prox = [max(0.0, 1 - abs(median(cats[c]) - ours[c]) / ours[c]) for c in shared]
        price_part = 50 * (sum(prox) / len(prox)) if prox else 0
        on_sale = [p for p in items if p.get("compare_at_usd")]
        avail = [p for p in items if p.get("available") is not None]
        out.append({
            "brand": b, "domain": items[0].get("domain"), "skus": len(items),
            "categories": {c: {"count": len(v), "median": round(median(v), 2), "ours": ours.get(c)} for c, v in sorted(cats.items())},
            "on_sale_share": round(len(on_sale) / len(items), 2), "in_stock_share": round(sum(p["available"] for p in avail) / len(avail), 2) if avail else None,
            "new_30d": sum(1 for p in items if (p.get("launched") or "") >= cutoff),
            "overlap": {"score": round(cat_part + price_part), "shared": shared, "estimate": True},
            "source": sorted({p["source"] for p in items}), "captured_on": max((p.get("captured_on") or "") for p in items) or None,
            "demo": any(p.get("demo") for p in items),
        })
    return sorted(out, key=lambda x: -x["overlap"]["score"])


def changes(prev: list[dict] | None, cur: list[dict]) -> list[dict]:
    if prev is None:
        return []
    key = lambda p: (p["brand"], p["product"].lower())
    a = {key(p): p for p in prev}
    b = {key(p): p for p in cur}
    out = []
    for k, p in b.items():
        if k not in a:
            out.append({"type": "new", "brand": p["brand"], "product": p["product"], "price": p["price_usd"], "url": p.get("url")})
        elif abs(a[k]["price_usd"] - p["price_usd"]) >= 0.01:
            out.append({"type": "price", "brand": p["brand"], "product": p["product"], "from": a[k]["price_usd"], "to": p["price_usd"], "url": p.get("url")})
        elif bool(a[k].get("compare_at_usd")) != bool(p.get("compare_at_usd")):
            out.append({"type": "sale_on" if p.get("compare_at_usd") else "sale_off", "brand": p["brand"], "product": p["product"], "price": p["price_usd"], "url": p.get("url")})
    for k, p in a.items():
        if k not in b:
            out.append({"type": "gone", "brand": p["brand"], "product": p["product"], "price": p["price_usd"]})
    return out


def stamp() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")
