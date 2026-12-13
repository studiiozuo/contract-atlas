"""Product catalog. These are the founder's launch prices from the business plan; they are
seeded into the database once and every field is then editable in the dashboard
(Catalog page). Nothing reads these constants after seeding.
"""
from __future__ import annotations

from .db import get_store

DEFAULT_PACKAGES = [
    {
        "id": "starter", "name": "Starter", "price_usd": 149, "billing": "one_time",
        "duration_seconds": 15, "revisions": 1, "turnaround_days": 5,
        "deliverables": ["15-second animation", "Branded visuals", "Licensed background music", "One revision"],
        "includes_voiceover": False, "includes_subtitles": False, "includes_storyboard": False,
        "formats": ["16:9"],
        "production_budget_pct": 15, "target_margin_pct": 60, "sort": 1, "active": True,
    },
    {
        "id": "growth", "name": "Growth", "price_usd": 399, "billing": "one_time",
        "duration_seconds": 30, "revisions": 2, "turnaround_days": 7,
        "deliverables": ["30-second animated commercial", "Custom character or product visuals",
                         "Voiceover", "Subtitles", "Two revisions"],
        "includes_voiceover": True, "includes_subtitles": True, "includes_storyboard": False,
        "formats": ["16:9", "9:16"],
        "production_budget_pct": 15, "target_margin_pct": 60, "sort": 2, "active": True,
    },
    {
        "id": "premium", "name": "Premium", "price_usd": 799, "billing": "one_time",
        "duration_seconds": 60, "revisions": 3, "turnaround_days": 10,
        "deliverables": ["60-second animated brand story", "Custom storyboard", "Cinematic animation",
                         "Voiceover and sound design", "Three revisions"],
        "includes_voiceover": True, "includes_subtitles": True, "includes_storyboard": True,
        "formats": ["16:9", "9:16", "1:1"],
        "production_budget_pct": 15, "target_margin_pct": 60, "sort": 3, "active": True,
    },
    {
        "id": "monthly", "name": "Monthly Content", "price_usd": 999, "billing": "monthly",
        "duration_seconds": 30, "revisions": 2, "turnaround_days": 30,
        "deliverables": ["Four 15-second animations", "Two 30-second commercials", "Monthly campaign strategy",
                         "Vertical and horizontal formatting as appropriate"],
        "includes_voiceover": True, "includes_subtitles": True, "includes_storyboard": False,
        "formats": ["16:9", "9:16"],
        # Monthly plans produce several videos; each gets its own project.
        "monthly_videos": [{"duration_seconds": 15, "count": 4}, {"duration_seconds": 30, "count": 2}],
        "production_budget_pct": 20, "target_margin_pct": 55, "sort": 4, "active": True,
    },
]

DEFAULT_UPGRADES = [
    {"id": "extra_revision", "name": "Additional revision", "price_usd": 49, "unit": "per revision",
     "description": "One more round of changes after your included revisions.", "active": True},
    {"id": "custom_mascot", "name": "Custom mascot development", "price_usd": 199, "unit": "one-time",
     "description": "An original character with a reference sheet you can reuse in future videos.", "active": True},
    {"id": "extra_format", "name": "Additional video format", "price_usd": 39, "unit": "per format",
     "description": "Another aspect ratio (for example 1:1 for feeds or 9:16 for Stories and Reels).", "active": True},
    {"id": "multilingual_vo", "name": "Multilingual voiceover", "price_usd": 79, "unit": "per language",
     "description": "A licensed voiceover and subtitles in another language.", "active": True},
    {"id": "extra_scene", "name": "Additional animation scene", "price_usd": 59, "unit": "per scene",
     "description": "One more animated scene of up to 5 seconds.", "active": True},
    {"id": "expedited", "name": "Expedited delivery", "price_usd": 99, "unit": "per project",
     "description": "Delivery in half the standard turnaround, subject to production capacity. "
                    "We confirm availability before charging.", "active": True,
     "requires_capacity_check": True},
]


def seed_catalog() -> None:
    """Insert defaults once. Existing rows (possibly edited) are never overwritten."""
    store = get_store()
    for p in DEFAULT_PACKAGES:
        if not store.get("studio_packages", p["id"]):
            store.insert("studio_packages", dict(p))
    for u in DEFAULT_UPGRADES:
        if not store.get("studio_upgrades", u["id"]):
            store.insert("studio_upgrades", dict(u))


def packages(active_only: bool = True) -> list[dict]:
    rows = get_store().list("studio_packages", {"active": True} if active_only else None, order="sort", desc=False)
    return rows


def upgrades(active_only: bool = True) -> list[dict]:
    return get_store().list("studio_upgrades", {"active": True} if active_only else None, order="price_usd", desc=False)


def package(package_id: str) -> dict | None:
    return get_store().get("studio_packages", package_id)


def production_budget_for(pkg: dict, price_paid: float | None = None) -> float:
    price = float(price_paid if price_paid is not None else pkg["price_usd"])
    return round(price * float(pkg.get("production_budget_pct", 15)) / 100.0, 2)
