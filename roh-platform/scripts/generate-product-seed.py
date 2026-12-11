"""Generate data/seed/products.json: 5 products x 4 collections, sizes S-3XL.

Prices and production costs are editable starting assumptions in minor units.
Production costs are DEMO ESTIMATES until real blank/print quotes are approved.
Garment colour is BLK pending verification against the founding design boards.
"""
import json, pathlib

SIZES = ["S", "M", "L", "XL", "2XL", "3XL"]
TYPES = [
    # code, name suffix, category, price, est. production cost, components
    ("TEE",  "Heritage T-Shirt",             "t-shirts",               4500, 1400, None),
    ("HOOD", "Heritage Hoodie",              "hoodies",                8500, 2800, None),
    ("PANT", "Heritage Sweatpants",          "sweatpants",             7500, 2400, None),
    ("SET",  "Hoodie + Sweatpants Set",      "tracksuits",            15000, None, ["HOOD", "PANT"]),
    ("FULL", "Complete Three-Piece Set",     "complete-heritage-sets", 18500, None, ["TEE", "HOOD", "PANT"]),
]
COLLECTIONS = [
    ("001", "CLAY & FIRE", "clay-and-fire"),
    ("002", "MENDED HISTORY", "mended-history"),
    ("003", "HAND-PULLED NOODLES", "hand-pulled-heritage"),  # original apparel title preserved
    ("004", "WOVEN MEMORY", "woven-memory"),
]
COLOR = "BLK"
out = []
for exp_id, coll_name, coll_slug in COLLECTIONS:
    for code, suffix, cat, price, cost, comps in TYPES:
        out.append({
            "parent_sku": f"ROH-{exp_id}-{code}-{COLOR}",
            "name": f"{coll_name} — {suffix}",
            "expedition_id": exp_id,
            "collection_slug": coll_slug,
            "category": cat,
            "type": code,
            "color": COLOR,
            "color_status": "pending_reference_verification",
            "regular_price": price,
            "production_cost_estimate": cost,
            "bundle_components": comps,
            "status": "draft",
            "initial_stock_per_size": 0,
            "variations": [
                {"size": s, "sku": f"ROH-{exp_id}-{code}-{COLOR}-{s}"} for s in SIZES
            ],
        })
pathlib.Path(__file__).resolve().parent.parent.joinpath("data/seed/products.json").write_text(
    json.dumps({"_notice": "Draft products. Not for sale until garment blanks, print layouts, DTF resolution, puff vinyl placement, costs and samples are approved.", "currency": "USD", "sizes": SIZES, "products": out}, indent=2) + "\n")
print(len(out), "products")
