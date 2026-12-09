import type { LatLng } from "./types";

/**
 * Small built-in list of US places so demo mode (and the command parser) can resolve
 * common locations without a paid Geocoding request. Coordinates are public-domain
 * city centroids. Live mode uses Google Geocoding / Autocomplete instead.
 */
export const GAZETTEER: { name: string; state: string; location: LatLng; zips?: string[] }[] = [
  { name: "Los Angeles", state: "CA", location: { lat: 34.0522, lng: -118.2437 }, zips: ["90012", "90015", "90021"] },
  { name: "Chino", state: "CA", location: { lat: 34.0122, lng: -117.6889 }, zips: ["91710"] },
  { name: "Chino Hills", state: "CA", location: { lat: 33.9898, lng: -117.7326 }, zips: ["91709"] },
  { name: "Ontario", state: "CA", location: { lat: 34.0633, lng: -117.6509 }, zips: ["91761", "91762", "91764"] },
  { name: "Pomona", state: "CA", location: { lat: 34.0551, lng: -117.7500 }, zips: ["91766", "91767", "91768"] },
  { name: "Rancho Cucamonga", state: "CA", location: { lat: 34.1064, lng: -117.5931 }, zips: ["91730"] },
  { name: "Riverside", state: "CA", location: { lat: 33.9806, lng: -117.3755 }, zips: ["92501"] },
  { name: "San Bernardino", state: "CA", location: { lat: 34.1083, lng: -117.2898 }, zips: ["92401"] },
  { name: "Irvine", state: "CA", location: { lat: 33.6846, lng: -117.8265 }, zips: ["92618"] },
  { name: "Anaheim", state: "CA", location: { lat: 33.8366, lng: -117.9143 }, zips: ["92805"] },
  { name: "Santa Ana", state: "CA", location: { lat: 33.7455, lng: -117.8677 }, zips: ["92701"] },
  { name: "Long Beach", state: "CA", location: { lat: 33.7701, lng: -118.1937 }, zips: ["90802"] },
  { name: "Pasadena", state: "CA", location: { lat: 34.1478, lng: -118.1445 }, zips: ["91101"] },
  { name: "San Diego", state: "CA", location: { lat: 32.7157, lng: -117.1611 }, zips: ["92101"] },
  { name: "San Francisco", state: "CA", location: { lat: 37.7749, lng: -122.4194 }, zips: ["94102", "94103"] },
  { name: "San Jose", state: "CA", location: { lat: 37.3382, lng: -121.8863 }, zips: ["95113"] },
  { name: "Oakland", state: "CA", location: { lat: 37.8044, lng: -122.2712 }, zips: ["94612"] },
  { name: "Sacramento", state: "CA", location: { lat: 38.5816, lng: -121.4944 }, zips: ["95814"] },
  { name: "Fresno", state: "CA", location: { lat: 36.7378, lng: -119.7871 }, zips: ["93721"] },
  { name: "Las Vegas", state: "NV", location: { lat: 36.1699, lng: -115.1398 }, zips: ["89101"] },
  { name: "Phoenix", state: "AZ", location: { lat: 33.4484, lng: -112.074 }, zips: ["85004"] },
  { name: "Seattle", state: "WA", location: { lat: 47.6062, lng: -122.3321 }, zips: ["98101"] },
  { name: "Portland", state: "OR", location: { lat: 45.5152, lng: -122.6784 }, zips: ["97204"] },
  { name: "Denver", state: "CO", location: { lat: 39.7392, lng: -104.9903 }, zips: ["80202"] },
  { name: "Salt Lake City", state: "UT", location: { lat: 40.7608, lng: -111.891 }, zips: ["84101"] },
  { name: "Dallas", state: "TX", location: { lat: 32.7767, lng: -96.797 }, zips: ["75201"] },
  { name: "Houston", state: "TX", location: { lat: 29.7604, lng: -95.3698 }, zips: ["77002"] },
  { name: "Austin", state: "TX", location: { lat: 30.2672, lng: -97.7431 }, zips: ["78701"] },
  { name: "San Antonio", state: "TX", location: { lat: 29.4241, lng: -98.4936 }, zips: ["78205"] },
  { name: "Chicago", state: "IL", location: { lat: 41.8781, lng: -87.6298 }, zips: ["60601", "60602"] },
  { name: "Minneapolis", state: "MN", location: { lat: 44.9778, lng: -93.265 }, zips: ["55401"] },
  { name: "Detroit", state: "MI", location: { lat: 42.3314, lng: -83.0458 }, zips: ["48226"] },
  { name: "Atlanta", state: "GA", location: { lat: 33.749, lng: -84.388 }, zips: ["30303"] },
  { name: "Miami", state: "FL", location: { lat: 25.7617, lng: -80.1918 }, zips: ["33130", "33131"] },
  { name: "Orlando", state: "FL", location: { lat: 28.5383, lng: -81.3792 }, zips: ["32801"] },
  { name: "Tampa", state: "FL", location: { lat: 27.9506, lng: -82.4572 }, zips: ["33602"] },
  { name: "Nashville", state: "TN", location: { lat: 36.1627, lng: -86.7816 }, zips: ["37203"] },
  { name: "Charlotte", state: "NC", location: { lat: 35.2271, lng: -80.8431 }, zips: ["28202"] },
  { name: "Washington", state: "DC", location: { lat: 38.9072, lng: -77.0369 }, zips: ["20001"] },
  { name: "Philadelphia", state: "PA", location: { lat: 39.9526, lng: -75.1652 }, zips: ["19102"] },
  { name: "New York", state: "NY", location: { lat: 40.7128, lng: -74.006 }, zips: ["10001", "10007"] },
  { name: "Brooklyn", state: "NY", location: { lat: 40.6782, lng: -73.9442 }, zips: ["11201"] },
  { name: "Boston", state: "MA", location: { lat: 42.3601, lng: -71.0589 }, zips: ["02108"] },
];

export function lookupPlace(q: string): { label: string; location: LatLng }[] {
  const s = q.trim().toLowerCase().replace(/,?\s*(usa|united states)$/, "");
  if (!s) return [];
  const zip = s.match(/\b\d{5}\b/)?.[0];
  const out = GAZETTEER.filter((g) => {
    if (zip) return g.zips?.includes(zip);
    const full = `${g.name}, ${g.state}`.toLowerCase();
    return full.startsWith(s) || g.name.toLowerCase().startsWith(s) || s.startsWith(g.name.toLowerCase());
  });
  // Prefer the longest matching name ("chino hills" over "chino").
  out.sort((a, b) => b.name.length - a.name.length);
  if (!zip) {
    const exact = out.filter((g) => s.startsWith(g.name.toLowerCase()));
    if (exact.length) out.splice(0, out.length, ...exact, ...out.filter((g) => !exact.includes(g)));
  }
  return out.slice(0, 6).map((g) => ({ label: `${g.name}, ${g.state}${zip ? ` ${zip}` : ""}`, location: g.location }));
}
