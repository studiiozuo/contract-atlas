#!/usr/bin/env python3
"""Bathtub Radar: investor-fit and competitor tracking for BATHTUB CEOs.

    python3 scripts/radar/radar.py scan     # run every enabled source, write preview/assets/data/radar.json
    python3 scripts/radar/radar.py demo     # write the clearly labelled demo dataset (radar.demo.json)
    python3 scripts/radar/radar.py status   # print the last scan's per-source status

Sources (see adapters/):
  * SEC EDGAR Form D / Form C funding signals   (live; needs RADAR_CONTACT and network access to sec.gov)
  * Competitor Shopify storefront catalogs       (live; you list the domains in config.json)
  * inputs/investors.csv, inputs/competitors.csv (manual workflow: facts you checked yourself)

The radar reads public data only. It never contacts investors or competitors,
never stores people's names or contact details, and labels every score as an estimate.
"""
from __future__ import annotations

import json
import random
import sys
import time
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

from adapters import manual_csv, sec_edgar, storefront  # noqa: E402
from adapters.net import SourceError  # noqa: E402
import analyze as an  # noqa: E402

HOW_TO = {
    "sec_edgar": "Allow www.sec.gov in this environment's network settings and set RADAR_CONTACT. Until then: look up filings on EDGAR yourself and add the investors you find to inputs/investors.csv.",
    "storefronts": "List competitor domains in config.json (sources.storefronts.domains) and allow those hosts. Non-Shopify stores: add products to inputs/competitors.csv.",
    "manual_investors": "Add rows to scripts/radar/inputs/investors.csv (see inputs/README.md).",
    "manual_competitors": "Add rows to scripts/radar/inputs/competitors.csv (see inputs/README.md).",
}
LABELS = {"sec_edgar": "SEC EDGAR · Form D & C", "storefronts": "Competitor storefronts", "manual_investors": "Investor list (manual)", "manual_competitors": "Competitor prices (manual)"}


def load_cfg() -> dict:
    return json.loads((HERE / "config.json").read_text())


def say(msg: str) -> None:
    print(msg, flush=True)


def step(name: str, fn, run: list) -> list:
    t0 = time.monotonic()
    say(f"→ {LABELS[name]}")
    entry = {"source": name, "label": LABELS[name], "started_at": an.stamp()}
    try:
        rows = fn()
        entry.update(status="ok" if rows else "empty", count=len(rows), message=f"{len(rows)} records")
    except SourceError as e:
        rows = []
        entry.update(status=e.status, count=0, message=e.message, how_to=HOW_TO[name])
    except Exception as e:  # an adapter bug must not hide the other sources
        rows = []
        entry.update(status="error", count=0, message=f"{type(e).__name__}: {e}", how_to=HOW_TO[name])
    entry["duration_ms"] = round((time.monotonic() - t0) * 1000)
    if entry["status"] == "empty":
        entry["how_to"] = HOW_TO[name]
    say(f"  {entry['status']}: {entry['message']}")
    run.append(entry)
    return rows


def build(cfg: dict, investors: list, signals: list, products: list, prev_products, run: list, mode: str) -> dict:
    catalog = json.loads((ROOT / cfg["catalog"]).read_text())
    ours = an.catalog_prices(catalog)
    for inv in investors:
        inv["fit"] = an.investor_fit(inv, cfg["target"])
    investors.sort(key=lambda i: -i["fit"]["score"])
    return {
        "schema": 1, "mode": mode, "generated_at": an.stamp(), "run": run,
        "target": cfg["target"], "ours": {"prices": ours, "products": len(catalog.get("products", [])), "status": "all drafts"},
        "investors": investors, "signals": sorted(signals, key=lambda s: s.get("filed", ""), reverse=True),
        "competitors": an.brands(products, ours), "market": an.market(products, ours),
        "changes": an.changes(prev_products, products), "products": products,
        "method": {"investor_fit": an.WEIGHTS, "high_fit": an.HIGH_FIT, "core_focus": cfg["target"].get("core_focus", []), "overlap": {"categories": 50, "price_proximity": 50}, "stale_days": an.STALE_DAYS,
                   "note": "Fit and overlap scores are estimates from the rules above. Filing facts and listed prices are verified at the source link on the date shown."},
    }


def scan() -> None:
    cfg = load_cfg()
    src = cfg["sources"]
    run: list = []
    signals = step("sec_edgar", lambda: sec_edgar.run(src["sec_edgar"], say), run) if src["sec_edgar"].get("enabled") else []
    shop = step("storefronts", lambda: storefront.run(src["storefronts"], say), run) if src["storefronts"].get("enabled") else []
    investors = step("manual_investors", lambda: manual_csv.investors(ROOT / src["manual_investors"]["path"], say), run)
    manual = step("manual_competitors", lambda: manual_csv.competitors(ROOT / src["manual_competitors"]["path"], say), run)
    products = shop + manual

    hist = ROOT / cfg["history"]
    hist.mkdir(parents=True, exist_ok=True)
    snaps = sorted(hist.glob("*.json"))
    prev = json.loads(snaps[-1].read_text()) if snaps else None
    data = build(cfg, investors, signals, products, prev, run, "live")
    if products:
        (hist / f"{date.today().isoformat()}.json").write_text(json.dumps(products))
    out = ROOT / cfg["out"]
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=1))
    say(f"\nwrote {out.relative_to(ROOT)}: {len(investors)} investor leads, {len(signals)} funding signals, {len(data['competitors'])} competitors, {len(products)} products")


# ------------------------------------------------------------------ demo data
# Everything below is FICTIONAL. Names use "(demo)" and domains use the reserved .example TLD.
DEMO_INVESTORS = [
    ("Lather Angels (demo)", "angel-group", "pre-seed;seed", 10000, 50000, "consumer;apparel;dtc", "US", False),
    ("Soapbox Seed Fund (demo)", "vc", "seed", 100000, 400000, "consumer;commerce;ai", "US", False),
    ("Tidewater Accelerator (demo)", "accelerator", "pre-seed", 20000, 125000, "consumer;creator economy;dtc", "remote", False),
    ("Crowdline Portal (demo)", "crowdfunding", "pre-seed;seed", 50000, 1000000, "consumer;apparel", "US", False),
    ("Night Shift Ventures (demo)", "vc", "series a", 1000000, 4000000, "fintech;b2b", "US", False),
    ("Founder Bath Club (demo)", "angel-group", "pre-seed", 5000, 25000, "creator economy;apparel;ai", "remote", True),
    ("Loop Commerce Studio (demo)", "strategic", "seed", 50000, 250000, "commerce;dtc;streetwear", "US", False),
    ("Small Brand Grant (demo)", "grant", "pre-seed", 5000, 15000, "consumer", "US", False),
    ("Deep Tech Partners (demo)", "vc", "seed;series a", 500000, 2000000, "ai;infrastructure", "US", False),
    ("Main Street Syndicate (demo)", "angel-group", "seed", 25000, 100000, "consumer;retail", "US", False),
]
DEMO_BRANDS = [
    ("Inbox Zero Apparel (demo)", "inboxzero.example", {"tee": (32, 40, 14), "hoodie": (68, 80, 6), "cap": (28, 34, 3)}),
    ("Remote Rich Club (demo)", "remoterich.example", {"tee": (38, 48, 18), "hoodie": (85, 110, 9), "cap": (35, 40, 5)}),
    ("Hustle Hours Co. (demo)", "hustlehours.example", {"tee": (24, 30, 22), "hoodie": (48, 58, 8)}),
    ("Deep Work Goods (demo)", "deepwork.example", {"tee": (45, 60, 9), "hoodie": (110, 140, 5), "robe": (120, 150, 2)}),
    ("Late Night Founders (demo)", "latenight.example", {"tee": (29, 36, 11), "cap": (25, 32, 6), "other": (15, 45, 7)}),
]
DEMO_SIGNALS = [
    ("Afterhours Uniform Co. (demo)", "D", "private-raise", "NY", "Retailing", 1500000, 900000),
    ("Sudsy Streetwear Inc. (demo)", "C", "crowdfunding", "CA", None, 250000, 118000),
    ("Agentwear Labs (demo)", "D", "private-raise", "TX", "Other", 3000000, 3000000),
    ("Commute-Free Clothing (demo)", "C", "crowdfunding", "FL", None, 124000, 61000),
    ("Boardroom Basics LLC (demo)", "D", "private-raise", "WA", "Retailing", 750000, 250000),
]


def demo() -> None:
    cfg = load_cfg()
    rnd = random.Random(1)  # fixed seed: the demo is identical on every run
    today = date.today()
    investors = []
    for i, (n, k, st, lo, hi, fo, geo, warm) in enumerate(DEMO_INVESTORS):
        investors.append({"id": f"demo-inv-{i}", "name": n, "kind": k, "stages": st.split(";"), "check_min_usd": lo, "check_max_usd": hi,
                          "focus": fo.split(";"), "geo": [geo], "source_url": None, "verified_on": (today - timedelta(days=rnd.choice([12, 40, 75, 220]))).isoformat(),
                          "warm_intro": warm, "notes": "Demonstration lead: not a real organisation.", "source": "demo", "verified": False, "demo": True})
    words = {"tee": ["Founder", "Prompt", "Offline", "Agent", "Async", "Equity", "Runway", "Pivot", "Ship It", "Standup", "Deck", "Burn"],
             "hoodie": ["Heavyweight", "Zip", "Night Shift", "Off-Site", "Quarterly"], "cap": ["Dad", "Snapback", "Trucker", "Five-Panel"],
             "robe": ["Lounge", "Waffle"], "other": ["Mug", "Tote", "Sticker Pack", "Socks"]}
    noun = {"tee": "Tee", "hoodie": "Hoodie", "cap": "Cap", "robe": "Robe", "other": ""}
    cur, prev = [], []
    for b, dom, cats in DEMO_BRANDS:
        for cat, (lo, hi, n) in cats.items():
            for j in range(n):
                price = round(rnd.uniform(lo, hi) / 2) * 2 - 0.01 if cat != "other" else round(rnd.uniform(lo, hi)) - 0.01
                launched = (today - timedelta(days=rnd.randint(0, 240))).isoformat()
                p = {"brand": b, "domain": dom, "product": f"{rnd.choice(words[cat])} {noun[cat]} {j + 1:02d}".strip(), "category": cat,
                     "price_usd": price, "compare_at_usd": round(price * 1.25, 2) if rnd.random() < 0.18 else None,
                     "available": rnd.random() > 0.12, "launched": launched, "url": None,
                     "source": "demo", "verified": False, "captured_on": today.isoformat(), "demo": True}
                cur.append(p)
                if launched < (today - timedelta(days=7)).isoformat():   # last week's snapshot, with a few price moves
                    q = dict(p)
                    if rnd.random() < 0.08:
                        q["price_usd"] = round(p["price_usd"] + rnd.choice([-6, -4, 4, 6]), 2)
                    prev.append(q)
    signals = [{"id": f"demo-sig-{i}", "kind": k, "company": c, "form": f, "filed": (today - timedelta(days=2 + 3 * i)).isoformat(), "state": s,
                **({"industry": ind} if ind else {}), "offering_usd": off, "sold_usd": sold, "matched": ["apparel"], "source": "demo",
                "source_url": None, "verified": False, "demo": True} for i, (c, f, k, s, ind, off, sold) in enumerate(DEMO_SIGNALS)]
    run = [{"source": s, "label": LABELS[s], "status": "demo", "count": n, "message": "Demonstration data generated locally: not real organisations, filings or prices.", "duration_ms": 0, "started_at": an.stamp()}
           for s, n in (("sec_edgar", len(signals)), ("storefronts", len(cur)), ("manual_investors", len(investors)), ("manual_competitors", 0))]
    data = build(cfg, investors, signals, cur, prev, run, "demo")
    out = ROOT / cfg["demo_out"]
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=1))
    say(f"wrote {out.relative_to(ROOT)} (DEMO): {len(investors)} leads, {len(signals)} signals, {len(data['competitors'])} brands, {len(cur)} products, {len(data['changes'])} changes")


def status() -> None:
    p = ROOT / load_cfg()["out"]
    if not p.exists():
        say("No scan yet: run `npm run radar`.")
        return
    d = json.loads(p.read_text())
    say(f"Last scan {d['generated_at']} ({d['mode']})")
    for r in d["run"]:
        say(f"  {r['label']:30} {r['status']:13} {r['message']}")


if __name__ == "__main__":
    {"scan": scan, "demo": demo, "status": status}.get((sys.argv[1:] or ["scan"])[0], lambda: say(__doc__))()
