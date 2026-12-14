"""Scoring and analysis. Every number produced here is an ESTIMATE and is labelled so.

Investor fit (0-100) = stage 30 + cheque 25 + focus 30 + geography 5 + warm intro 10.
  cheque: full marks when their range covers the ideal single cheque (10-25% of the round),
          15 when it only overlaps 4-60% of the round, 5 otherwise, 10 when unknown.
  focus:  core tags (target.core_focus) count 2, other target tags 1; 5 points of match = full marks.
Similar-service score (0-100) = 45 for any core-lane match + 15 per extra core match + 20 per adjacent match.
"""
from __future__ import annotations

from datetime import date, datetime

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


def tag_similarity(tags: list[str], what: str, target: dict) -> dict:
    """Similarity for manual entries: the same core/near logic, on the tags and description you gave."""
    hay = " ".join(tags) + " " + what.lower()
    core = [f for f in target.get("core_focus", []) if f in hay]
    near = [f for f in target["focus"] if f not in core and f in hay]
    return {"score": min(100, 45 * bool(core) + 15 * max(0, len(core) - 1) + 20 * len(near)), "matched": core + near, "estimate": True}


def stamp() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")
