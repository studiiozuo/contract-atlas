// Approximate coordinates for the radar map. Companies are placed at their city, state or country
// centroid (never a street address); unknown locations are not plotted.
const CITY: Record<string, [number, number]> = {
  "san francisco": [37.77, -122.42], "los angeles": [34.05, -118.24], "new york": [40.71, -74.0], "new york city": [40.71, -74.0], brooklyn: [40.68, -73.94],
  austin: [30.27, -97.74], atlanta: [33.75, -84.39], miami: [25.76, -80.19], chicago: [41.88, -87.63], seattle: [47.61, -122.33], boston: [42.36, -71.06],
  denver: [39.74, -104.99], nashville: [36.16, -86.78], "san diego": [32.72, -117.16], "palo alto": [37.44, -122.14], "san jose": [37.34, -121.89],
  toronto: [43.65, -79.38], vancouver: [49.28, -123.12], london: [51.51, -0.13], berlin: [52.52, 13.4], paris: [48.86, 2.35], amsterdam: [52.37, 4.9],
  lagos: [6.52, 3.38], nairobi: [-1.29, 36.82], tokyo: [35.68, 139.69], seoul: [37.57, 126.98], singapore: [1.35, 103.82], sydney: [-33.87, 151.21],
  "mexico city": [19.43, -99.13], "são paulo": [-23.55, -46.63], "sao paulo": [-23.55, -46.63], dubai: [25.2, 55.27], bangalore: [12.97, 77.59], bengaluru: [12.97, 77.59],
  dublin: [53.35, -6.26], stockholm: [59.33, 18.07], "tel aviv": [32.09, 34.78],
};
const STATE: Record<string, [number, number]> = {
  CA: [36.8, -119.4], NY: [42.9, -75.5], TX: [31.0, -99.0], FL: [28.6, -82.4], GA: [32.7, -83.4], IL: [40.0, -89.2], WA: [47.4, -120.5], MA: [42.3, -71.8],
  CO: [39.0, -105.5], TN: [35.9, -86.4], NC: [35.6, -79.4], OR: [44.0, -120.5], AZ: [34.3, -111.7], NV: [39.3, -116.6], UT: [39.3, -111.7], PA: [40.9, -77.8],
  OH: [40.3, -82.8], MI: [44.3, -85.4], NJ: [40.1, -74.7], VA: [37.5, -78.9], MN: [46.3, -94.3], MD: [39.0, -76.8], DC: [38.9, -77.04],
};
const COUNTRY: Record<string, [number, number]> = {
  "united states": [39.8, -98.6], usa: [39.8, -98.6], us: [39.8, -98.6], canada: [56.1, -106.3], "united kingdom": [54.0, -2.0], uk: [54.0, -2.0], germany: [51.2, 10.4],
  france: [46.6, 2.2], netherlands: [52.1, 5.3], ireland: [53.4, -8.2], spain: [40.4, -3.7], italy: [42.8, 12.6], sweden: [62.0, 15.0], nigeria: [9.1, 8.7],
  kenya: [0.0, 37.9], "south africa": [-30.6, 22.9], india: [21.0, 78.0], japan: [36.2, 138.3], "south korea": [36.5, 127.9], singapore: [1.35, 103.82],
  australia: [-25.3, 133.8], brazil: [-14.2, -51.9], mexico: [23.6, -102.6], "united arab emirates": [24.0, 54.0], israel: [31.0, 35.0],
};

export function locate(c: { city?: string; state?: string; country?: string; id: string }): { lat: number; lng: number; precision: "city" | "state" | "country" } | null {
  // small deterministic jitter so co-located companies don't overlap exactly
  let h = 0;
  for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const j = (n: number) => ((((h >> n) & 0xff) / 255) - 0.5) * 1.2;
  const city = c.city && CITY[c.city.toLowerCase()];
  if (city) return { lat: city[0] + j(0) * 0.4, lng: city[1] + j(8) * 0.4, precision: "city" };
  const st = c.state && STATE[c.state.toUpperCase()];
  if (st) return { lat: st[0] + j(0), lng: st[1] + j(8), precision: "state" };
  const co = c.country && COUNTRY[c.country.toLowerCase()];
  if (co) return { lat: co[0] + j(0) * 2, lng: co[1] + j(8) * 2, precision: "country" };
  return null;
}
