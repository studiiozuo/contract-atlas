"""Competitor storefronts: the public catalog JSON that Shopify stores serve at /products.json.

Reads only what any shopper can see (product titles, types, prices, compare-at
prices, availability, launch dates). Only domains the founder lists in
config.json are read, robots.txt is respected, and requests are spaced out.
Non-Shopify stores return an error here: use inputs/competitors.csv for them.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone

from .net import Fetcher, SourceError

CATS = (
    ("hoodie", ("hoodie", "hoody", "sweatshirt", "crewneck", "pullover")),
    ("tee", ("tee", "t-shirt", "tshirt", "shirt", "longsleeve", "long sleeve")),
    ("cap", ("cap", "hat", "beanie", "snapback", "trucker")),
    ("robe", ("robe", "loungewear", "lounge")),
)


def category(*texts: str) -> str:
    hay = " ".join(t for t in texts if t).lower()
    for cat, words in CATS:
        if any(w in hay for w in words):
            return cat
    return "other"


def _price(v) -> float | None:
    try:
        return round(float(v), 2) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None


def products(domain: str, data: dict, now: str) -> list[dict]:
    out = []
    for p in data.get("products", []):
        vs = p.get("variants") or []
        prices = [x for x in (_price(v.get("price")) for v in vs) if x is not None]
        compare = [x for x in (_price(v.get("compare_at_price")) for v in vs) if x is not None]
        if not prices:
            continue
        price = min(prices)
        out.append({
            "brand": domain, "domain": domain, "product": p.get("title", "").strip(),
            "category": category(p.get("product_type", ""), p.get("title", ""), " ".join(p.get("tags", []) if isinstance(p.get("tags"), list) else [str(p.get("tags", ""))])),
            "price_usd": price,  # store currency is assumed USD; noted on the dashboard
            "compare_at_usd": max(compare) if compare and max(compare) > price else None,
            "available": any(v.get("available") for v in vs) if any("available" in v for v in vs) else None,
            "launched": (p.get("published_at") or p.get("created_at") or "")[:10] or None,
            "url": f"https://{domain}/products/{p.get('handle', '')}",
            "source": "storefront", "verified": True, "captured_on": now[:10],
        })
    return out


def run(cfg: dict, log) -> list[dict]:
    domains = [d.strip().lower().removeprefix("https://").removeprefix("http://").strip("/") for d in cfg.get("domains", []) if d.strip()]
    if not domains:
        raise SourceError("needs_config", "No competitor domains listed: add them to sources.storefronts.domains in scripts/radar/config.json")
    f = Fetcher(delay_s=cfg.get("delay_s", 2.0))
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    rows, problems = [], []
    for d in domains:
        got = 0
        try:
            for page in range(1, cfg.get("max_pages", 4) + 1):
                raw = f.get(f"https://{d}/products.json?limit=250&page={page}", "application/json")
                items = products(d, json.loads(raw), now)
                rows += items
                got += len(items)
                if len(items) < 250:
                    break
            log(f"  {d}: {got} products")
        except (SourceError, json.JSONDecodeError) as e:
            msg = getattr(e, "message", f"{d}: not a Shopify catalog")
            problems.append((getattr(e, "status", "error"), msg))
            log(f"  {d}: {msg}")
    if problems and not rows:
        status = "blocked" if all(s == "blocked" for s, _ in problems) else problems[0][0]
        raise SourceError(status, "; ".join(m for _, m in problems))
    return rows
