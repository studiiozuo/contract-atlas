/**
 * Estimated Google Maps Platform list prices (USD per request), used only for the
 * in-app estimate. They are NOT provider billing limits. Google's monthly free usage
 * per SKU is ignored here, so estimates err on the high side. Check
 * https://mapsplatform.google.com/pricing/ and edit these values if they change.
 */
export const SKU_PRICES: Record<string, { label: string; perRequest: number }> = {
  "nearby.pro": { label: "Nearby Search Pro", perRequest: 32 / 1000 },
  "nearby.enterprise": { label: "Nearby Search Enterprise", perRequest: 35 / 1000 },
  "text.pro": { label: "Text Search Pro", perRequest: 32 / 1000 },
  "text.enterprise": { label: "Text Search Enterprise", perRequest: 35 / 1000 },
  "details.essentials": { label: "Place Details Essentials", perRequest: 5 / 1000 },
  "details.pro": { label: "Place Details Pro", perRequest: 17 / 1000 },
  "details.enterprise": { label: "Place Details Enterprise", perRequest: 20 / 1000 },
  "photo": { label: "Place Photo", perRequest: 7 / 1000 },
  "geocode": { label: "Geocoding", perRequest: 5 / 1000 },
  "autocomplete": { label: "Autocomplete request", perRequest: 2.83 / 1000 },
  "maps.load": { label: "Dynamic Maps load", perRequest: 7 / 1000 },
  "claude.commander": { label: "Claude — Commander parse", perRequest: 0.004 },
  "claude.analyst": { label: "Claude — Analyst summary", perRequest: 0.01 },
};

export type Sku = keyof typeof SKU_PRICES;

export const priceOf = (sku: string) => SKU_PRICES[sku]?.perRequest ?? 0;

export function formatUsd(v: number): string {
  if (v === 0) return "$0.00";
  if (v < 0.01) return `$${v.toFixed(3)}`;
  return `$${v.toFixed(2)}`;
}
