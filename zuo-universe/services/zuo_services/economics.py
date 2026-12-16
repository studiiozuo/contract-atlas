"""Episode economics. Mirrors zuo_economics() in PHP and calculate() in TypeScript.

All three implementations clamp inputs identically; tests/test_economics.py and
frontend/src/lib/economics.test.ts pin the same reference cases.
Figures are self-reported by the founder and are labelled as such on the site.
"""
from __future__ import annotations

import math
from dataclasses import asdict, dataclass

DEFAULTS = {"duration": 90.0, "hours": 1.0, "cost": 100.0, "revenue": 500.0, "episodes": 12}


def _clamp(v: float, lo: float, hi: float) -> float:
    try:
        v = float(v)
    except (TypeError, ValueError):
        return lo
    if not math.isfinite(v):
        return lo
    return min(hi, max(lo, v))


@dataclass(frozen=True)
class Economics:
    runtime_seconds: float
    hours: float
    expenses: float
    revenue: float
    contribution: float
    margin: float

    def as_dict(self) -> dict[str, float]:
        return asdict(self)


def calculate(duration: float = DEFAULTS["duration"], hours: float = DEFAULTS["hours"],
              cost: float = DEFAULTS["cost"], revenue: float = DEFAULTS["revenue"],
              episodes: float = DEFAULTS["episodes"]) -> Economics:
    n = max(1, math.floor(_clamp(episodes, 1, 1000)))
    d = _clamp(duration, 0, 7200)
    h = _clamp(hours, 0, 1000)
    c = _clamp(cost, 0, 1e7)
    r = _clamp(revenue, 0, 1e7)
    total_rev = r * n
    total_cost = c * n
    contribution = total_rev - total_cost
    return Economics(d * n, h * n, total_cost, total_rev, contribution, contribution / total_rev if total_rev > 0 else 0.0)


def format_duration(seconds: float) -> str:
    s = round(seconds)
    h, m, r = s // 3600, (s % 3600) // 60, s % 60
    return f"{h}:{m:02d}:{r:02d}" if h else f"{m}:{r:02d}"
