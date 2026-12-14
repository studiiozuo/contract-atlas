#!/usr/bin/env python3
"""Bathtub Radar: investor opportunities and a feed of similar services for BATHTUB CEOs.

    python3 scripts/radar/radar.py scan     # run every enabled source, write preview/assets/data/radar.json
    python3 scripts/radar/radar.py demo     # write the clearly labelled demo dataset (radar.demo.json)
    python3 scripts/radar/radar.py status   # print the last scan's per-source status

Sources (see adapters/):
  * SEC EDGAR latest Form D / C   new venture funds (investor leads) + similar companies raising
  * SEC EDGAR full-text search    Form C crowdfunding filings from brands in the same lane
  * inputs/investors.csv          investor leads you verified yourself (scored for fit)
  * inputs/similar.csv            similar brands / services you spotted yourself

Results accumulate in scripts/radar/history/store.json (gitignored), so each scan adds to
the feed and flags what is new. The radar reads public data only, never contacts anyone,
never stores people's names, and labels every score as an estimate.
"""
from __future__ import annotations

import json
import sys
import time
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

from adapters import manual_csv, sec_edgar, sec_fts  # noqa: E402
from adapters.net import SourceError  # noqa: E402
import analyze as an  # noqa: E402

LABELS = {"sec_edgar": "SEC EDGAR · latest Form D & C", "sec_fts": "SEC EDGAR · full-text search (Form C)",
          "manual_investors": "Investor list (manual)", "manual_similar": "Similar services (manual)"}
HOW_TO = {
    "sec_edgar": "Needs network access to www.sec.gov and RADAR_CONTACT set to a name and email for SEC's fair-access policy.",
    "sec_fts": "Needs network access to efts.sec.gov and RADAR_CONTACT. Search phrases live in config.json (sources.sec_fts.phrases).",
    "manual_investors": "Add organisations you've checked to scripts/radar/inputs/investors.csv (see inputs/README.md).",
    "manual_similar": "Add brands or services you've spotted to scripts/radar/inputs/similar.csv (see inputs/README.md).",
}
KEEP_DAYS = 800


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
        entry.update(status=e.status, count=0, message=e.message)
    except Exception as e:  # one adapter failing must not hide the others
        rows = []
        entry.update(status="error", count=0, message=f"{type(e).__name__}: {e}")
    entry["duration_ms"] = round((time.monotonic() - t0) * 1000)
    if entry["status"] != "ok":
        entry["how_to"] = HOW_TO[name]
    say(f"  {entry['status']}: {entry['message']}")
    run.append(entry)
    return rows


def build(cfg: dict, investors: list, funds: list, similar: list, run: list, mode: str) -> dict:
    for inv in investors:
        inv["fit"] = an.investor_fit(inv, cfg["target"])
    investors.sort(key=lambda i: -i["fit"]["score"])
    funds.sort(key=lambda f: (f.get("filed") or ""), reverse=True)
    similar.sort(key=lambda s: (s.get("filed") or ""), reverse=True)
    return {
        "schema": 2, "mode": mode, "generated_at": an.stamp(), "run": run, "target": cfg["target"],
        "investors": investors, "funds": funds, "similar": similar,
        "new": [{"kind": r["kind"], "name": r["name"], "id": r["id"]} for r in funds + similar if r.get("new")],
        "method": {"investor_fit": an.WEIGHTS, "high_fit": an.HIGH_FIT, "core_focus": cfg["target"].get("core_focus", []),
                   "similar": {"core": 45, "extra_core": 15, "adjacent": 20}, "stale_days": an.STALE_DAYS,
                   "fund_days": cfg["sources"]["sec_edgar"].get("fund_days", 60),
                   "note": "Fit and similarity scores are estimates from the rules above. Filing facts (amounts, dates, websites, portals) are as filed with the SEC on the date shown."},
    }


def scan() -> None:
    cfg = load_cfg()
    src = cfg["sources"]
    run: list = []
    sec = step("sec_edgar", lambda: sec_edgar.run(src["sec_edgar"], say), run) if src["sec_edgar"].get("enabled") else []
    fts = step("sec_fts", lambda: sec_fts.run(src["sec_fts"], say), run) if src["sec_fts"].get("enabled") else []
    investors = step("manual_investors", lambda: manual_csv.investors(ROOT / src["manual_investors"]["path"], say), run)
    spotted = step("manual_similar", lambda: manual_csv.similar(ROOT / src["manual_similar"]["path"], say), run)

    # rolling store of SEC records: keeps what earlier scans found, flags first sightings
    hist = ROOT / cfg["history"]
    hist.mkdir(parents=True, exist_ok=True)
    store_p = hist / "store.json"
    store = json.loads(store_p.read_text()) if store_p.exists() else {}
    first_scan = not store
    now = an.stamp()
    for r in sec + fts:
        old = store.get(r["id"])
        store[r["id"]] = {**(old or {}), **r, "first_seen": (old or {}).get("first_seen", now), "last_seen": now}
    cutoff = (date.today() - timedelta(days=KEEP_DAYS)).isoformat()
    store = {k: v for k, v in store.items() if (v.get("filed") or "9") >= cutoff}
    store_p.write_text(json.dumps(store, indent=1))

    fund_cut = (date.today() - timedelta(days=src["sec_edgar"].get("fund_days", 60))).isoformat()
    recs = [{**v, "new": (not first_scan) and v["first_seen"] == now} for v in store.values()]
    funds = [r for r in recs if r["kind"] == "fund" and (r.get("filed") or "") >= fund_cut]
    similar = [r for r in recs if r["kind"] == "similar"]
    for s in spotted:
        s["similarity"] = an.tag_similarity(s.get("tags", []), s.get("what", ""), cfg["target"])
    data = build(cfg, investors, funds, similar + spotted, run, "live")
    out = ROOT / cfg["out"]
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=1))
    say(f"\nwrote {out.relative_to(ROOT)}: {len(investors)} scored leads, {len(funds)} new venture funds, {len(data['similar'])} similar services, {len(data['new'])} new since last scan")


# ------------------------------------------------------------------ demo data
# Everything below is FICTIONAL. Names end in "(demo)" and websites use the reserved .example TLD.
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
DEMO_FUNDS = [  # name, state, offered, sold, days ago, spv, new
    ("Suds Ventures Fund I, L.P. (demo)", "CA", 25000000, 9000000, 1, False, True),
    ("Remote Work Capital II (demo)", "NY", 60000000, 41000000, 3, False, True),
    ("Creator Stack Fund (demo)", "TX", 12000000, 12000000, 9, False, False),
    ("Bubble SPV 14, a Series of Demo Fund LLC (demo)", "DE", 850000, 850000, 12, True, False),
    ("Main Street Consumer Fund III (demo)", "IL", 40000000, 15500000, 26, False, False),
]
DEMO_SIMILAR = [  # name, channel, form, website, portal, target, max, revenue, staff, matched, days ago, location, new, what
    ("Inbox Zero Apparel (demo)", "crowdfunding", "C", "https://inboxzero.example", "Demo Portal LLC", 10000, 124000, 180000, 3, ["streetwear", "graphic tees"], 4, "Austin, TX", True, None),
    ("Remote Rich Club (demo)", "crowdfunding", "C", "https://remoterich.example", "Demo Funding Portal", 25000, 618000, 420000, 6, ["apparel brand", "streetwear", "apparel entrepreneurs"], 21, "Miami, FL", False, None),
    ("Hustle Hours Co. (demo)", "private raise", "D", None, None, None, 750000, None, None, ["apparel", "brand"], 33, "Atlanta, GA", False, None),
    ("Deep Work Goods (demo)", "crowdfunding", "C", "https://deepwork.example", "Demo Portal LLC", 15000, 250000, 64000, 2, ["clothing brand"], 58, "Portland, OR", False, None),
    ("Late Night Founders (demo)", "spotted", None, "https://latenight.example", None, None, None, None, None, ["streetwear", "ai"], 6, None, False, "Merch for indie hackers; drops tied to launch days."),
    ("Agentwear Labs (demo)", "crowdfunding", "C", "https://agentwear.example", "Demo Funding Portal", 50000, 1235000, 910000, 7, ["streetwear", "clothing artificial intelligence"], 75, "San Francisco, CA", False, None),
    ("Commute-Free Clothing (demo)", "crowdfunding", "C", "https://commutefree.example", "Demo Portal LLC", 10000, 107000, None, 1, ["merch brand"], 120, "Denver, CO", False, None),
    ("Boardroom Basics (demo)", "spotted", None, "https://boardroombasics.example", None, None, None, None, None, ["apparel", "dtc"], 2, None, True, "Minimal founder uniforms sold DTC; no AI angle."),
]


def demo() -> None:
    import random
    cfg = load_cfg()
    rnd = random.Random(1)  # fixed seed: the demo is identical on every run
    today = date.today()
    ago = lambda d: (today - timedelta(days=d)).isoformat()
    investors = [{"id": f"demo-inv-{i}", "name": n, "kind": k, "stages": st.split(";"), "check_min_usd": lo, "check_max_usd": hi,
                  "focus": fo.split(";"), "geo": [geo], "source_url": None, "verified_on": ago(rnd.choice([12, 40, 75, 220])),
                  "warm_intro": warm, "notes": "Demonstration lead: not a real organisation.", "source": "demo", "verified": False, "demo": True}
                 for i, (n, k, st, lo, hi, fo, geo, warm) in enumerate(DEMO_INVESTORS)]
    funds = [{"id": f"demo-fund-{i}", "kind": "fund", "name": n, "form": "D", "filed": ago(d), "state": s, "industry": "Pooled Investment Fund",
              "fund_type": "Venture Capital Fund", "offering_usd": off, "sold_usd": sold, "spv": spv, "new": new, "source": "demo",
              "source_url": None, "verified": False, "demo": True} for i, (n, s, off, sold, d, spv, new) in enumerate(DEMO_FUNDS)]
    similar = []
    core_phrases = set(cfg["sources"]["sec_fts"]["phrases"]["core"]) | {"apparel", "streetwear"}
    for i, (n, ch, form, web, portal, tgt, mx, rev, staff, matched, d, loc, new, what) in enumerate(DEMO_SIMILAR):
        core = [m for m in matched if m in core_phrases]
        near = [m for m in matched if m not in core]
        rec = {"id": f"demo-sim-{i}", "kind": "similar", "name": n, "channel": ch, "form": form, "filed": ago(d), "location": loc,
               "website": web, "portal": portal, "minimum_usd": tgt, "offering_usd": mx, "revenue_usd": rev, "employees": staff,
               "what": what, "new": new, "similarity": {"score": min(100, 45 * bool(core) + 15 * max(0, len(core) - 1) + 20 * len(near)), "matched": matched, "estimate": True},
               "source": "demo", "source_url": None, "verified": False, "demo": True}
        similar.append({k: v for k, v in rec.items() if v is not None})
    run = [{"source": s, "label": LABELS[s], "status": "demo", "count": c, "message": "Demonstration data generated locally: not real organisations or filings.", "duration_ms": 0, "started_at": an.stamp()}
           for s, c in (("sec_edgar", len(funds) + 1), ("sec_fts", 5), ("manual_investors", len(investors)), ("manual_similar", 2))]
    data = build(cfg, investors, funds, similar, run, "demo")
    out = ROOT / cfg["demo_out"]
    out.write_text(json.dumps(data, indent=1))
    say(f"wrote {out.relative_to(ROOT)} (DEMO): {len(investors)} leads, {len(funds)} funds, {len(similar)} similar services")


def status() -> None:
    p = ROOT / load_cfg()["out"]
    if not p.exists():
        say("No scan yet: run `npm run radar`.")
        return
    d = json.loads(p.read_text())
    say(f"Last scan {d['generated_at']} ({d['mode']})")
    for r in d["run"]:
        say(f"  {r['label']:40} {r['status']:13} {r['message']}")


if __name__ == "__main__":
    {"scan": scan, "demo": demo, "status": status}.get((sys.argv[1:] or ["scan"])[0], lambda: say(__doc__))()
