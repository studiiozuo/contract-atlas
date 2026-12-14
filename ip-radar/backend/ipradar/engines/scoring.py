"""100-point IP scoring model.

Each dimension returns a fraction 0..1 that is multiplied by its (user-configurable) weight.
Every dimension states its basis:
  * "measured"  — computed from a recorded metric with a source URL (e.g. Gutenberg downloads)
  * "derived"   — computed from research findings (copyright engine output)
  * "assessed"  — subjective heuristic / AI judgement. Shown as such in the UI.
No audience size, views or traffic figures are ever invented: absent metrics are listed as missing
data and the score is marked provisional.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Optional

DEFAULT_WEIGHTS = {
    "copyright_evidence": 20, "audience_demand": 15, "franchise_scalability": 15, "storytelling_potential": 10,
    "animation_feasibility": 10, "viral_potential": 10, "merchandise_potential": 10, "competitive_opportunity": 5,
    "production_economics": 5,
}
LABELS = {
    "copyright_evidence": "Copyright evidence", "audience_demand": "Audience demand",
    "franchise_scalability": "Franchise scalability", "storytelling_potential": "Storytelling potential",
    "animation_feasibility": "Animation feasibility", "viral_potential": "Viral potential",
    "merchandise_potential": "Merchandise potential", "competitive_opportunity": "Competitive opportunity",
    "production_economics": "Production economics",
}

# Heuristic priors per discovery category: (franchise, story, animation, viral, merch, economics)
GENRE_PRIORS: dict[str, tuple[float, ...]] = {
    "Ancient mythology":      (0.90, 0.85, 0.70, 0.80, 0.85, 0.55),
    "Chinese mythology":      (0.90, 0.85, 0.70, 0.80, 0.85, 0.55),
    "Japanese folklore":      (0.85, 0.80, 0.80, 0.85, 0.85, 0.70),
    "African folklore":       (0.85, 0.80, 0.85, 0.75, 0.80, 0.75),
    "European fairy tales":   (0.80, 0.75, 0.85, 0.70, 0.80, 0.80),
    "American literature":    (0.50, 0.70, 0.55, 0.50, 0.40, 0.60),
    "Classic science fiction":(0.80, 0.80, 0.60, 0.75, 0.75, 0.45),
    "Horror":                 (0.70, 0.80, 0.70, 0.90, 0.65, 0.65),
    "Detective stories":      (0.85, 0.85, 0.65, 0.70, 0.45, 0.70),
    "Adventure novels":       (0.75, 0.80, 0.60, 0.65, 0.65, 0.50),
    "Historical fiction":     (0.55, 0.70, 0.50, 0.50, 0.40, 0.45),
    "Martial arts":           (0.75, 0.75, 0.65, 0.85, 0.75, 0.55),
    "Fantasy":                (0.85, 0.80, 0.70, 0.75, 0.85, 0.55),
    "Comedy":                 (0.65, 0.70, 0.80, 0.85, 0.60, 0.80),
    "Educational fables":     (0.80, 0.60, 0.90, 0.70, 0.75, 0.90),
    "Philosophical stories":  (0.45, 0.65, 0.60, 0.55, 0.35, 0.70),
    "Classic comics":         (0.70, 0.60, 0.85, 0.75, 0.75, 0.75),
}
DEFAULT_PRIOR = (0.6, 0.65, 0.65, 0.6, 0.55, 0.65)

# Titles with very heavy existing film/TV/animation adaptation (assessed list; lowers competitive opportunity).
SATURATED = ["alice", "sherlock", "dracula", "frankenstein", "christmas carol", " oz", "peter pan", "treasure island",
             "jungle book", "pinocchio", "robin hood", "cinderella", "snow white", "little women", "tom sawyer",
             "huckleberry", "jekyll", "war of the worlds", "time machine", "moby", "center of the earth",
             "around the world in", "three musketeers", "monte cristo", "sleepy hollow", "pride and prejudice",
             "beauty and the beast", "arabian nights", "aladdin", "gulliver", "robinson crusoe", "wind in the willows",
             "secret garden", "heidi", "black beauty", "hunchback", "phantom of the opera", "invisible man",
             "twenty thousand leagues", "king arthur", "odyssey", "iliad", "hamlet", "romeo", "grimm", "andersen"]


def saturation_for(title: str, downloads: Optional[int]) -> str:
    t = f" {title.lower()}"
    if any(s in t for s in SATURATED):
        return "high"
    if downloads and downloads > 20000:
        return "medium"
    return "low"


def _prior(categories: list[str]) -> tuple[float, ...]:
    ps = [GENRE_PRIORS[c] for c in categories if c in GENRE_PRIORS] or [DEFAULT_PRIOR]
    return tuple(max(p[i] for p in ps) * 0.6 + sum(p[i] for p in ps) / len(ps) * 0.4 for i in range(6))


def _dim(key: str, frac: float, rationale: str, basis: str, confidence: str, evidence=None, missing=None, risks=None) -> dict:
    return {"key": key, "label": LABELS[key], "fraction": round(max(0.0, min(1.0, frac)), 3), "rationale": rationale,
            "basis": basis, "confidence": confidence, "evidence": evidence or [], "missing": missing or [], "risks": risks or []}


def _mval(metrics: dict, key: str) -> Optional[float]:
    m = metrics.get(key)
    return None if not m or m.get("value") is None else float(m["value"])


def score_story(story: dict, weights: Optional[dict] = None) -> dict:
    """`story` keys: title, categories, subjects, metrics, copyright_status, copyright_confidence,
    word_count_est, audiences, risks (list of {kind, note})."""
    weights = weights or DEFAULT_WEIGHTS
    if round(sum(weights.values()), 6) != 100:
        raise ValueError(f"Scoring weights must total 100 (got {sum(weights.values())})")
    cats = story.get("categories") or []
    pf, ps, pa, pv, pm, pe = _prior(cats)
    metrics = story.get("metrics") or {}
    risks = story.get("risks") or []
    status, conf = story.get("copyright_status", "GREY"), story.get("copyright_confidence", "low")
    words = story.get("word_count_est")
    downloads = _mval(metrics, "gutenberg_downloads_30d")
    cat_txt = ", ".join(cats) or "uncategorised"
    dims = []

    # Copyright evidence (derived) ----------------------------------------------------------------
    cf = {"GREEN": {"high": 1.0, "medium": 0.88, "low": 0.72}.get(conf, 0.72), "YELLOW": 0.4, "GREY": 0.15, "RED": 0.0}[status]
    dims.append(_dim("copyright_evidence", cf, f"Copyright research status {status} with {conf} confidence.", "derived", conf,
                     evidence=[f"Copyright finding: {status}"],
                     missing=[] if status == "GREEN" else ["Unresolved copyright research"],
                     risks=[r["note"] for r in risks if r.get("kind") in ("trademark", "character", "renewal", "translation")]))

    # Audience demand (measured) ------------------------------------------------------------------
    parts, ev = [], []
    if downloads is not None:
        parts.append(min(1.0, math.log10(downloads + 1) / 5.0))   # 100k downloads/30d -> 1.0
        ev.append(f"{int(downloads):,} Project Gutenberg downloads in the last 30 days ({metrics['gutenberg_downloads_30d']['source']})")
    wtr = _mval(metrics, "openlibrary_want_to_read")
    if wtr is not None:
        parts.append(min(1.0, math.log10(wtr + 1) / 4.0))         # 10k want-to-read -> 1.0
        ev.append(f"{int(wtr):,} Open Library 'want to read' entries")
    yt = _mval(metrics, "youtube_top_views")
    if yt is not None:
        parts.append(min(1.0, math.log10(yt + 1) / 8.0))          # 100M views -> 1.0
        ev.append(f"{int(yt):,} views on the top YouTube result for the title (YouTube Data API)")
    iad = _mval(metrics, "ia_downloads_total")
    if iad is not None:
        parts.append(min(1.0, math.log10(iad + 1) / 6.0))
        ev.append(f"{int(iad):,} all-time Internet Archive downloads")
    missing = []
    if yt is None:
        missing.append("No video-platform demand data (configure YOUTUBE_API_KEY for the Trend Analyst)")
    if parts:
        af = sum(parts) / len(parts)
        dims.append(_dim("audience_demand", af, "Reader-interest proxies from public catalogs. These measure readers, not viewers; "
                         "they are proxies, not audience size.", "measured", "medium" if len(parts) >= 2 else "low", ev, missing))
    else:
        dims.append(_dim("audience_demand", 0.3, "No measured demand data yet; neutral-low placeholder.", "measured", "none", [],
                         ["No demand metric recorded"] + missing))

    # Assessed dimensions -------------------------------------------------------------------------
    size_bonus = 0.0
    size_note = "length unknown"
    if words:
        size_bonus = 0.1 if words > 80000 else 0.05 if words > 30000 else -0.05 if words < 8000 else 0.0
        size_note = f"~{words:,} words of source material"
    anthology = any(k in " ".join(story.get("subjects") or []).lower() for k in ("tales", "folklore", "legends", "fables", "short stories"))
    dims.append(_dim("franchise_scalability", pf + size_bonus + (0.05 if anthology else 0),
                     f"Genre profile ({cat_txt}); {size_note}" + ("; anthology of tales suits episodic seasons." if anthology else "."),
                     "assessed", "low", missing=["No competitive franchise data; heuristic only"]))
    dims.append(_dim("storytelling_potential", ps, f"Genre profile for {cat_txt}: conflict density and character arcs typical of the form.",
                     "assessed", "low"))
    short_form = "short_form" in (story.get("audiences") or [])
    dims.append(_dim("animation_feasibility", pa + (0.05 if short_form else 0),
                     f"Visual tractability of {cat_txt} for stylised 90-second episodes" + (" (short episodic source)." if short_form else "."),
                     "assessed", "low"))
    dims.append(_dim("viral_potential", pv, f"Hook strength typical of {cat_txt} in short-form vertical video. Not based on platform data.",
                     "assessed", "low", missing=["No social trend data recorded"]))
    dims.append(_dim("merchandise_potential", pm, f"Character/creature/iconography density typical of {cat_txt}.", "assessed", "low"))
    sat = story.get("saturation") or saturation_for(story.get("title", ""), int(downloads) if downloads else None)
    comp = {"low": 0.85, "medium": 0.6, "high": 0.3}[sat]
    dims.append(_dim("competitive_opportunity", comp, f"Existing adaptation saturation assessed as {sat}.", "assessed", "low",
                     risks=["Crowded market: needs a distinctive angle"] if sat == "high" else []))
    dims.append(_dim("production_economics", pe, f"Typical scene/effects complexity for {cat_txt}.", "assessed", "low"))

    total = 0.0
    for d in dims:
        d["weight"] = weights[d["key"]]
        d["points"] = round(d["fraction"] * d["weight"], 2)
        total += d["points"]
    provisional = any(d["missing"] for d in dims if d["basis"] in ("measured", "derived"))
    eligible = status == "GREEN"
    reason = None if eligible else {"RED": "Copyright: protected or restricted", "YELLOW": "Copyright research unresolved",
                                    "GREY": "Copyright information insufficient"}[status]
    return {"total": round(total, 1), "dimensions": dims, "weights": dict(weights), "provisional": provisional,
            "eligible": eligible, "ineligible_reason": reason, "saturation": sat,
            "franchise_potential": round(dims[2]["fraction"] * 100), "merch_potential": round(dims[6]["fraction"] * 100),
            "research_date": datetime.now(timezone.utc).isoformat(timespec="seconds")}


def complexity_multiplier(categories: list[str]) -> float:
    pe = _prior(categories)[5]
    return round(1.0 + (1.0 - pe) * 1.2, 2)   # 1.0 (simple) .. ~1.66 (effects-heavy)


def estimate_production_cost(categories: list[str], episodes: int, cost_per_episode: float) -> float:
    return round(episodes * cost_per_episode * complexity_multiplier(categories), 2)


def audiences_for(categories: list[str], subjects: list[str], words: Optional[int]) -> list[str]:
    s = " ".join(subjects).lower()
    out = []
    if any(k in s for k in ("juvenile", "children", "fairy tales", "fables", "nursery")) or \
            any(c in categories for c in ("Educational fables", "European fairy tales")):
        out.append("children")
    if any(k in s for k in ("horror", "gothic", "ghost", "murder", "crime", "war", "vampire")) or "Horror" in categories:
        out.append("adult")
    if not out:
        out.append("family")
    if any(k in s for k in ("short stories", "tales", "fables", "legends", "folklore", "anecdotes")) or (words and words < 40000):
        out.append("short_form")
    return out
