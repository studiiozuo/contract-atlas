"""Generate data/seed/products.json: 5 products x 4 collections, sizes S-3XL.

Prices and production costs are editable starting assumptions in minor units.
Production costs are DEMO ESTIMATES until real blank/print quotes are approved.
Garment colour BLK = acid-washed black, verified against the founding design boards.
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
COMPONENT_IMAGES = {"TEE": ["tee"], "HOOD": ["hoodie"], "PANT": ["pants"], "SET": ["hoodie", "pants"], "FULL": ["tee", "hoodie", "pants"]}

BOARD = {"001": "001-clay-and-fire-board.png", "002": "002-mended-history-board.png", "003": "003-hand-pulled-noodles-board.png", "004": "004-woven-memory-board.png"}

def images(exp_id, code):
    """Theme-relative cutouts from the founding design boards (front first, then back)."""
    out = []
    for g in COMPONENT_IMAGES[code]:
        for view in ("front", "back"):
            out.append({"src": f"assets/garments/{exp_id}-{g}-{view}.webp", "garment": g, "view": view,
                        "source": "assets/references/" + BOARD[exp_id]})
    return out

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
            "color_status": "board_reference_acid_wash_black",
            "color_note": "Acid-washed / mineral-washed black per founding design board; blank supplier shade to be matched at sampling.",
            "images": images(exp_id, code),
            "image_notice": "Design-board render, not a photograph of a produced garment.",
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
