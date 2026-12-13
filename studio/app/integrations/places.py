"""Google Places API (New) — Text Search, an authorised public business directory.

Pricing (Text Search Pro fields incl. website/phone): check
https://developers.google.com/maps/billing-and-pricing/pricing — Google gives a monthly
free usage allowance per SKU. The configured per-request cost is recorded in the ledger.

Terms: Google allows storing the place ID indefinitely; other Places content may only be
cached temporarily. The prospect record therefore keeps `place_id` as the key, and the
website analyser (the business's own site) is the long-term source of contact evidence.
"""
from __future__ import annotations

import httpx

from ..config import get_settings
from ..db import get_setting

ENDPOINT = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = ",".join([
    "places.id", "places.displayName", "places.formattedAddress", "places.websiteUri",
    "places.nationalPhoneNumber", "places.businessStatus", "places.userRatingCount",
    "places.rating", "places.primaryType", "places.googleMapsUri", "nextPageToken",
])


class PlacesUnavailable(RuntimeError):
    pass


def available() -> bool:
    return bool(get_settings().google_places_api_key)


def cost_per_request() -> float:
    return float(get_setting("places_cost_per_request_usd", 0.035))


def text_search(query: str, max_results: int = 20) -> list[dict]:
    s = get_settings()
    if not available():
        raise PlacesUnavailable("GOOGLE_PLACES_API_KEY is not configured.")
    out: list[dict] = []
    page_token = None
    with httpx.Client(timeout=s.outbound_http_timeout) as client:
        while len(out) < max_results:
            body = {"textQuery": query, "pageSize": min(20, max_results - len(out))}
            if page_token:
                body["pageToken"] = page_token
            r = client.post(ENDPOINT, json=body, headers={
                "X-Goog-Api-Key": s.google_places_api_key, "X-Goog-FieldMask": FIELD_MASK})
            if r.status_code >= 400:
                raise RuntimeError(f"Places search failed: {r.status_code} {r.text[:200]}")
            data = r.json()
            out += data.get("places", [])
            page_token = data.get("nextPageToken")
            if not page_token:
                break
    return out[:max_results]
