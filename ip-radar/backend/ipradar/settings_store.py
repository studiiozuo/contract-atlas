"""Persistent app settings with defaults."""
from __future__ import annotations

import copy
from typing import Any

from sqlalchemy.orm import Session

from .engines.finance import DEFAULT_ASSUMPTIONS
from .engines.scoring import DEFAULT_WEIGHTS
from .models import Setting

DEFAULTS: dict[str, Any] = {
    "scoring_weights": DEFAULT_WEIGHTS,
    "financial_assumptions": DEFAULT_ASSUMPTIONS,
    "scanner": {
        "enabled": True,              # daily scan while the worker runs
        "paused": False,
        "interval_hours": 24,
        "max_new_per_scan": 40,       # scanning limit
        "max_enrich_per_scan": 120,   # Gutenberg RDF lookups per scan (1 req/s)
        "sources": ["gutenberg", "internet_archive"],
        "categories": [],             # empty = all
        "language": "en",
        "min_pub_year": None, "max_pub_year": None,
        "last_scan_at": None,
    },
    "research": {"jurisdiction": "US", "auto_research_new": True, "extra_jurisdictions": ["EU", "UK", "CA", "JP"]},
    "llm": {
        # Using the LLM costs money: it stays off until the user turns it on in Settings (that is the authorization).
        "enabled": False,
        "monthly_budget_usd": 25.0,
        "per_task_max_usd": 2.0,
    },
    "production": {"default_platform": "generic", "aspect": "9:16", "episodes_per_season": 18},
    "agents": {"paused": []},
}


def get(s: Session, key: str) -> Any:
    row = s.get(Setting, key)
    base = copy.deepcopy(DEFAULTS.get(key))
    if row is None:
        return base
    if isinstance(base, dict) and isinstance(row.value, dict):
        return {**base, **row.value}
    return row.value


def put(s: Session, key: str, value: Any) -> Any:
    row = s.get(Setting, key)
    if row is None:
        s.add(Setting(key=key, value=value))
    else:
        row.value = value
    s.flush()
    return get(s, key)


def all_settings(s: Session) -> dict:
    return {k: get(s, k) for k in DEFAULTS}
