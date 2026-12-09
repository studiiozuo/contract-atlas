/**
 * Google Places API (New) + Geocoding client.
 *
 * Framework-free on purpose: used by the Next.js route handlers (production runtime)
 * and by the stdio MCP server in /mcp (development tooling). Never import from client code.
 * Uses official endpoints only — no scraping of Google Maps.
 */
import type { Business, BusinessDetails, BusinessStatus, LatLng } from "../types";
import { MAX_RADIUS_M } from "../geo";
import { typeLabel } from "../categories";

const BASE = "https://places.googleapis.com/v1";

export type FieldLevel = "basic" | "contact";

/** Minimal field masks. "contact" adds Enterprise-tier fields (rating, website, phone, open now). */
const SEARCH_FIELDS: Record<FieldLevel, string[]> = {
  basic: [
    "places.id",
    "places.displayName",
    "places.location",
    "places.primaryType",
    "places.primaryTypeDisplayName",
    "places.types",
    "places.businessStatus",
    "places.formattedAddress",
    "places.googleMapsUri",
    "places.photos",
  ],
  contact: [] as string[],
};
SEARCH_FIELDS.contact = [
  ...SEARCH_FIELDS.basic,
  "places.rating",
  "places.userRatingCount",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.currentOpeningHours.openNow",
];

const DETAIL_FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteUri",
  "googleMapsUri",
  "rating",
  "userRatingCount",
  "businessStatus",
  "regularOpeningHours.weekdayDescriptions",
  "currentOpeningHours.openNow",
  "photos",
  "primaryTypeDisplayName",
  "editorialSummary",
];

export const SKU = {
  nearby: (level: FieldLevel) => (level === "contact" ? "nearby.enterprise" : "nearby.pro"),
  text: (level: FieldLevel) => (level === "contact" ? "text.enterprise" : "text.pro"),
  details: "details.enterprise",
  hours: "details.enterprise",
  photo: "photo",
  geocode: "geocode",
  autocomplete: "autocomplete",
};

export class PlacesError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: "auth" | "rate_limited" | "invalid_argument" | "not_found" | "upstream" | "not_configured",
  ) {
    super(message);
  }
}

type RawPlace = {
  id: string;
  displayName?: { text: string };
  location?: { latitude: number; longitude: number };
  primaryType?: string;
  primaryTypeDisplayName?: { text: string };
  types?: string[];
  businessStatus?: BusinessStatus;
  formattedAddress?: string;
  googleMapsUri?: string;
  photos?: { name: string; authorAttributions?: { displayName: string }[] }[];
  rating?: number;
  userRatingCount?: number;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  currentOpeningHours?: { openNow?: boolean };
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  editorialSummary?: { text: string };
};

async function call<T>(apiKey: string, path: string, init: { method: "GET" | "POST"; fieldMask?: string; body?: unknown }): Promise<T> {
  if (!apiKey) throw new PlacesError("GOOGLE_PLACES_API_KEY is not configured", 503, "not_configured");
  const res = await fetch(`${BASE}${path}`, {
    method: init.method,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      ...(init.fieldMask ? { "X-Goog-FieldMask": init.fieldMask } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw await toError(res);
  return (await res.json()) as T;
}

async function toError(res: Response): Promise<PlacesError> {
  let msg = `Google API error ${res.status}`;
  try {
    const j = (await res.json()) as { error?: { message?: string; status?: string } };
    if (j.error?.message) msg = j.error.message;
  } catch {
    /* ignore */
  }
  const code =
    res.status === 429 ? "rate_limited" : res.status === 401 || res.status === 403 ? "auth" : res.status === 400 ? "invalid_argument" : res.status === 404 ? "not_found" : "upstream";
  return new PlacesError(msg, res.status, code);
}

function normalize(p: RawPlace, level: FieldLevel, method: Business["method"], scanId: string): Business {
  const contact = level === "contact";
  return {
    id: p.id,
    source: "google",
    name: p.displayName?.text ?? "Unnamed place",
    location: { lat: p.location?.latitude ?? 0, lng: p.location?.longitude ?? 0 },
    address: p.formattedAddress,
    primaryType: p.primaryType,
    primaryTypeLabel: p.primaryTypeDisplayName?.text ?? typeLabel(p.primaryType),
    types: p.types ?? [],
    rating: p.rating,
    userRatingCount: p.userRatingCount,
    website: p.websiteUri,
    websiteState: !contact ? "not_requested" : p.websiteUri ? "listed" : "not_listed",
    phone: p.nationalPhoneNumber,
    phoneState: !contact ? "not_requested" : p.nationalPhoneNumber ? "listed" : "not_listed",
    status: p.businessStatus ?? "UNKNOWN",
    openNow: p.currentOpeningHours?.openNow,
    googleMapsUri: p.googleMapsUri,
    photoNames: p.photos?.slice(0, 3).map((ph) => ph.name),
    photoAttributions: p.photos?.[0]?.authorAttributions?.map((a) => a.displayName),
    retrievedAt: new Date().toISOString(),
    method,
    scanId,
  };
}

export type NearbyInput = {
  center: LatLng;
  radiusM: number;
  includedTypes: string[];
  maxResults?: number;
  rank?: "DISTANCE" | "POPULARITY";
  level?: FieldLevel;
  scanId?: string;
};

export async function searchNearby(apiKey: string, input: NearbyInput): Promise<Business[]> {
  const level = input.level ?? "contact";
  const body = {
    includedTypes: input.includedTypes.slice(0, 50),
    maxResultCount: Math.min(20, Math.max(1, input.maxResults ?? 20)),
    rankPreference: input.rank ?? "POPULARITY",
    locationRestriction: {
      circle: {
        center: { latitude: input.center.lat, longitude: input.center.lng },
        radius: Math.min(MAX_RADIUS_M, Math.max(1, input.radiusM)),
      },
    },
  };
  const data = await call<{ places?: RawPlace[] }>(apiKey, "/places:searchNearby", {
    method: "POST",
    fieldMask: SEARCH_FIELDS[level].join(","),
    body,
  });
  return (data.places ?? []).map((p) => normalize(p, level, "nearby", input.scanId ?? "adhoc"));
}

export type TextInput = {
  query: string;
  center?: LatLng;
  radiusM?: number;
  pageToken?: string;
  level?: FieldLevel;
  scanId?: string;
};

export async function searchText(apiKey: string, input: TextInput): Promise<{ places: Business[]; nextPageToken?: string }> {
  const level = input.level ?? "contact";
  const body: Record<string, unknown> = { textQuery: input.query.slice(0, 200), pageSize: 20 };
  if (input.pageToken) body.pageToken = input.pageToken;
  if (input.center) {
    // Text Search only accepts a circle as a *bias*; results outside the radius are
    // removed by the caller.
    body.locationBias = {
      circle: {
        center: { latitude: input.center.lat, longitude: input.center.lng },
        radius: Math.min(MAX_RADIUS_M, Math.max(1, input.radiusM ?? 5000)),
      },
    };
  }
  const data = await call<{ places?: RawPlace[]; nextPageToken?: string }>(apiKey, "/places:searchText", {
    method: "POST",
    fieldMask: [...SEARCH_FIELDS[level], "nextPageToken"].join(","),
    body,
  });
  return {
    places: (data.places ?? []).map((p) => normalize(p, level, "text", input.scanId ?? "adhoc")),
    nextPageToken: data.nextPageToken,
  };
}

const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,300}$/;
export const isPlaceId = (id: string) => PLACE_ID_RE.test(id);

export async function getDetails(apiKey: string, placeId: string): Promise<BusinessDetails> {
  if (!isPlaceId(placeId)) throw new PlacesError("Invalid place id", 400, "invalid_argument");
  const p = await call<RawPlace>(apiKey, `/places/${encodeURIComponent(placeId)}`, { method: "GET", fieldMask: DETAIL_FIELDS.join(",") });
  return {
    id: p.id,
    source: "google",
    name: p.displayName?.text ?? "Unnamed place",
    address: p.formattedAddress,
    phone: p.nationalPhoneNumber,
    internationalPhone: p.internationalPhoneNumber,
    website: p.websiteUri,
    googleMapsUri: p.googleMapsUri,
    rating: p.rating,
    userRatingCount: p.userRatingCount,
    status: p.businessStatus ?? "UNKNOWN",
    weekdayHours: p.regularOpeningHours?.weekdayDescriptions,
    openNow: p.currentOpeningHours?.openNow,
    photoNames: p.photos?.slice(0, 6).map((ph) => ph.name),
    photoAttributions: p.photos?.[0]?.authorAttributions?.map((a) => a.displayName),
    primaryTypeLabel: p.primaryTypeDisplayName?.text,
    editorialSummary: p.editorialSummary?.text,
    retrievedAt: new Date().toISOString(),
  };
}

export async function getHours(apiKey: string, placeId: string) {
  if (!isPlaceId(placeId)) throw new PlacesError("Invalid place id", 400, "invalid_argument");
  const p = await call<RawPlace>(apiKey, `/places/${encodeURIComponent(placeId)}`, {
    method: "GET",
    fieldMask: "id,displayName,regularOpeningHours.weekdayDescriptions,currentOpeningHours.openNow,businessStatus",
  });
  return {
    id: p.id,
    name: p.displayName?.text,
    status: p.businessStatus ?? "UNKNOWN",
    openNow: p.currentOpeningHours?.openNow,
    weekdayHours: p.regularOpeningHours?.weekdayDescriptions ?? [],
  };
}

const PHOTO_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
export const isPhotoName = (n: string) => PHOTO_RE.test(n);

/** Resolve a photo resource to a short-lived googleusercontent URL (does not contain the key). */
export async function getPhotoUri(apiKey: string, photoName: string, maxWidthPx = 480): Promise<string> {
  if (!isPhotoName(photoName)) throw new PlacesError("Invalid photo name", 400, "invalid_argument");
  if (!apiKey) throw new PlacesError("GOOGLE_PLACES_API_KEY is not configured", 503, "not_configured");
  const url = `${BASE}/${photoName}/media?maxWidthPx=${Math.min(1600, Math.max(64, maxWidthPx))}&skipHttpRedirect=true`;
  const res = await fetch(url, { headers: { "X-Goog-Api-Key": apiKey }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
  if (!res.ok) throw await toError(res);
  const j = (await res.json()) as { photoUri?: string };
  if (!j.photoUri) throw new PlacesError("No photo URI returned", 502, "upstream");
  return j.photoUri;
}

export type GeocodeResult = { label: string; location: LatLng; placeId?: string };

export async function geocode(apiKey: string, address: string): Promise<GeocodeResult[]> {
  if (!apiKey) throw new PlacesError("GOOGLE_PLACES_API_KEY is not configured", 503, "not_configured");
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address.slice(0, 200))}&key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
  if (!res.ok) throw await toError(res);
  const j = (await res.json()) as {
    status: string;
    error_message?: string;
    results: { formatted_address: string; place_id: string; geometry: { location: LatLng } }[];
  };
  if (j.status === "ZERO_RESULTS") return [];
  if (j.status === "OVER_QUERY_LIMIT") throw new PlacesError("Geocoding rate limit", 429, "rate_limited");
  if (j.status === "REQUEST_DENIED") throw new PlacesError(j.error_message ?? "Geocoding request denied", 403, "auth");
  if (j.status !== "OK") throw new PlacesError(j.error_message ?? j.status, 502, "upstream");
  return j.results.slice(0, 5).map((r) => ({ label: r.formatted_address, location: r.geometry.location, placeId: r.place_id }));
}

export async function autocomplete(apiKey: string, input: string, sessionToken?: string) {
  const data = await call<{ suggestions?: { placePrediction?: { placeId: string; text: { text: string } } }[] }>(apiKey, "/places:autocomplete", {
    method: "POST",
    body: {
      input: input.slice(0, 120),
      includedPrimaryTypes: ["locality", "postal_code", "administrative_area_level_1", "sublocality", "neighborhood"],
      includedRegionCodes: ["us"],
      ...(sessionToken ? { sessionToken } : {}),
    },
  });
  return (data.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is { placeId: string; text: { text: string } } => !!p)
    .map((p) => ({ placeId: p.placeId, label: p.text.text }));
}

export async function placeLocation(apiKey: string, placeId: string, sessionToken?: string): Promise<GeocodeResult> {
  if (!isPlaceId(placeId)) throw new PlacesError("Invalid place id", 400, "invalid_argument");
  const qs = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : "";
  const p = await call<RawPlace>(apiKey, `/places/${encodeURIComponent(placeId)}${qs}`, { method: "GET", fieldMask: "id,formattedAddress,location" });
  return { label: p.formattedAddress ?? "", location: { lat: p.location!.latitude, lng: p.location!.longitude }, placeId: p.id };
}
