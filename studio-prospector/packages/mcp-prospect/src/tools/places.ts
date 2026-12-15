import { z } from "zod";
import { normalizeDomain } from "@sp/db";
import { defineTool, ToolError } from "../tool.js";

const PLACES_URL = "https://places.googleapis.com/v1/places:searchText";
const FIELDS = [
  "places.id", "places.displayName", "places.websiteUri", "places.formattedAddress",
  "places.primaryTypeDisplayName", "places.types", "places.userRatingCount", "places.businessStatus",
].join(",");

const PlacesResponse = z.object({
  places: z.array(z.object({
    id: z.string(),
    displayName: z.object({ text: z.string() }).optional(),
    websiteUri: z.string().optional(),
    formattedAddress: z.string().optional(),
    primaryTypeDisplayName: z.object({ text: z.string() }).optional(),
    types: z.array(z.string()).optional(),
    userRatingCount: z.number().optional(),
    businessStatus: z.string().optional(),
  })).default([]),
});

export const searchBusinesses = defineTool({
  name: "search_businesses",
  description:
    "Search Google Places for businesses matching a query in a location. Returns name, website, normalized domain, " +
    "address and category. Closed businesses and results without a website are dropped. Does not save anything.",
  input: z.object({
    query: z.string().trim().min(2).max(200).describe('What to search for, e.g. "B2B SaaS company"'),
    location: z.string().trim().min(2).max(120).describe('Where, e.g. "Austin, TX"'),
    limit: z.number().int().min(1).max(20).default(10).describe("Max results (Places returns at most 20 per call)"),
  }),
  async handler({ query, location, limit }, ctx) {
    const key = ctx.env.GOOGLE_PLACES_API_KEY;
    if (!key) throw new ToolError("GOOGLE_PLACES_API_KEY is not set in .env", "missing_api_key");

    const res = await ctx.fetch(PLACES_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
      body: JSON.stringify({ textQuery: `${query} in ${location}`, pageSize: limit }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new ToolError(`Google Places returned ${res.status}: ${(await res.text()).slice(0, 300)}`, "upstream_error");
    const { places } = PlacesResponse.parse(await res.json());

    const seen = new Set<string>();
    const results = [];
    for (const p of places) {
      if (p.businessStatus && p.businessStatus !== "OPERATIONAL") continue;
      const domain = p.websiteUri ? normalizeDomain(p.websiteUri) : null;
      if (!domain || seen.has(domain)) continue;
      seen.add(domain);
      results.push({
        placeId: p.id,
        name: p.displayName?.text ?? domain,
        website: p.websiteUri,
        domain,
        address: p.formattedAddress ?? null,
        category: p.primaryTypeDisplayName?.text ?? p.types?.[0] ?? null,
        reviewCount: p.userRatingCount ?? null,
      });
    }
    return { query, location, count: results.length, results };
  },
});
