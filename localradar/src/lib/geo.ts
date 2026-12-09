import type { LatLng } from "./types";

export const METERS_PER_MILE = 1609.344;
/** Places API (New) circle radius limit. */
export const MAX_RADIUS_M = 50_000;
export const RADIUS_OPTIONS_MI = [1, 3, 5, 10, 15, 25, 30] as const;

export const milesToMeters = (mi: number) => mi * METERS_PER_MILE;
export const metersToMiles = (m: number) => m / METERS_PER_MILE;

export function haversine(a: LatLng, b: LatLng): number {
  const R = 6_371_008.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Offset a point by metres east/north. */
export function offset(p: LatLng, east: number, north: number): LatLng {
  const dLat = north / 111_320;
  const dLng = east / (111_320 * Math.cos((p.lat * Math.PI) / 180));
  return { lat: p.lat + dLat, lng: p.lng + dLng };
}

export type Tile = { center: LatLng; radiusM: number; index: number };

/**
 * Split a search circle into sub-circles so each Nearby Search (max 20 results each)
 * covers a smaller area. The number of tiles is capped by the per-scan request budget.
 * Layouts: 1 (centre), 7 (centre + hex ring), 19 (two rings).
 */
export function planTiles(center: LatLng, radiusM: number, maxTiles: number): Tile[] {
  const r = Math.min(radiusM, MAX_RADIUS_M);
  if (maxTiles < 7 || r <= 2000) return [{ center, radiusM: r, index: 0 }];
  if (maxTiles < 19) {
    // 7 circles (radius ≈ r/2, ring at r·√3/2) cover a circle of radius r with slight overlap.
    const sub = r * 0.52;
    const ring = r * 0.866;
    const tiles: Tile[] = [{ center, radiusM: sub, index: 0 }];
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k + Math.PI / 6;
      tiles.push({ center: offset(center, Math.cos(a) * ring, Math.sin(a) * ring), radiusM: sub, index: k + 1 });
    }
    return tiles;
  }
  const sub = r * 0.34;
  const tiles: Tile[] = [{ center, radiusM: sub, index: 0 }];
  let i = 1;
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k;
    tiles.push({ center: offset(center, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36), radiusM: sub, index: i++ });
  }
  for (let k = 0; k < 12; k++) {
    const a = (Math.PI / 6) * k;
    tiles.push({ center: offset(center, Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7), radiusM: sub, index: i++ });
  }
  return tiles;
}

export function formatDistance(m?: number): string {
  if (m == null) return "—";
  const mi = metersToMiles(m);
  return mi < 0.1 ? `${Math.round(m * 3.281)} ft` : `${mi.toFixed(mi < 10 ? 1 : 0)} mi`;
}

/** Web Mercator metres per screen pixel at a zoom level. */
export function metersPerPixel(lat: number, zoom: number): number {
  return (156_543.033_92 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

/** Zoom level that fits a radius into roughly `px` pixels. */
export function zoomForRadius(lat: number, radiusM: number, px = 260): number {
  const z = Math.log2((156_543.033_92 * Math.cos((lat * Math.PI) / 180) * px) / radiusM);
  return Math.max(3, Math.min(18, Math.floor(z * 2) / 2));
}

export function isValidLatLng(p: unknown): p is LatLng {
  if (!p || typeof p !== "object") return false;
  const { lat, lng } = p as LatLng;
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}
