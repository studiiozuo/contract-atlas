#!/usr/bin/env -S npx tsx
/**
 * LOCALRADAR Google Places MCP server (stdio).
 *
 * Development / agent tooling: lets an MCP client (Claude Code, Claude Desktop, …)
 * query the official Google Places API (New) using the same client code as the app.
 * It is NOT used by the production web runtime — the Next.js route handlers call
 * src/lib/places/core.ts directly with budget guards.
 *
 * Requires GOOGLE_PLACES_API_KEY in the environment (except get_supported_place_types
 * and check_website_availability). Every paid tool reports the estimated SKU cost.
 * Results are returned for the session only; nothing is written to disk.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { autocomplete, geocode, getDetails, getHours, getPhotoUri, PlacesError, searchNearby, searchText, SKU } from "../../src/lib/places/core";
import { checkWebsite } from "../../src/lib/website-check";
import { CATEGORIES, GROUPS } from "../../src/lib/categories";
import { MAX_RADIUS_M, haversine } from "../../src/lib/geo";
import { formatUsd, priceOf } from "../../src/lib/pricing";

const KEY = process.env.GOOGLE_PLACES_API_KEY ?? "";
const MAX_CALLS = Number(process.env.LOCALRADAR_MCP_MAX_CALLS ?? 50);
let calls = 0;
let spent = 0;

const server = new McpServer({ name: "localradar-google-places", version: "1.0.0" });

const LatLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
type Content = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(data: unknown, sku?: string): Content {
  const meta = sku ? { estimatedCostUsd: priceOf(sku), sku, sessionCalls: calls, sessionEstimatedUsd: Number(spent.toFixed(4)) } : undefined;
  return { content: [{ type: "text", text: JSON.stringify(meta ? { ...((data as object) ?? {}), _usage: meta, _attribution: "Data © Google. Show Google Maps attribution when displaying." } : data, null, 2) }] };
}
function fail(e: unknown): Content {
  const msg = e instanceof PlacesError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : String(e);
  return { content: [{ type: "text", text: `Error — ${msg}` }], isError: true };
}
/** Session guard: refuses to run once the per-process call cap is reached. */
async function paid<T>(sku: string, fn: () => Promise<T>): Promise<T> {
  if (!KEY) throw new PlacesError("GOOGLE_PLACES_API_KEY is not set for this MCP server", 503, "not_configured");
  if (calls >= MAX_CALLS) throw new PlacesError(`Session cap of ${MAX_CALLS} paid calls reached (LOCALRADAR_MCP_MAX_CALLS). Restart the server to reset.`, 429, "rate_limited");
  calls++;
  spent += priceOf(sku);
  return fn();
}

server.registerTool(
  "search_nearby_businesses",
  {
    title: "Search nearby businesses",
    description: "Nearby Search (New) by official place types inside a circle. Max 20 results per call and radius ≤ 50 km — results are a sample, not a complete list.",
    inputSchema: {
      center: LatLng,
      radiusMeters: z.number().min(50).max(MAX_RADIUS_M),
      includedTypes: z.array(z.string().regex(/^[a-z_]+$/)).min(1).max(20),
      maxResults: z.number().int().min(1).max(20).optional(),
      rank: z.enum(["POPULARITY", "DISTANCE"]).optional(),
      fieldLevel: z.enum(["basic", "contact"]).optional().describe("basic = cheaper Pro SKU; contact adds rating/website/phone (Enterprise SKU)"),
    },
  },
  async (a) => {
    const sku = SKU.nearby(a.fieldLevel ?? "contact");
    try {
      const places = await paid(sku, () => searchNearby(KEY, { center: a.center, radiusM: a.radiusMeters, includedTypes: a.includedTypes, maxResults: a.maxResults, rank: a.rank, level: a.fieldLevel, scanId: "mcp" }));
      return ok({ count: places.length, capped: places.length >= 20, places }, sku);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  "search_businesses_by_text",
  {
    title: "Search businesses by text",
    description: "Text Search (New) biased to a circle. Results outside the circle are removed. Use for categories without an official place type. Up to 20 per page.",
    inputSchema: {
      query: z.string().min(2).max(200),
      center: LatLng.optional(),
      radiusMeters: z.number().min(50).max(MAX_RADIUS_M).optional(),
      pageToken: z.string().max(2000).optional(),
      fieldLevel: z.enum(["basic", "contact"]).optional(),
    },
  },
  async (a) => {
    const sku = SKU.text(a.fieldLevel ?? "contact");
    try {
      const r = await paid(sku, () => searchText(KEY, { query: a.query, center: a.center, radiusM: a.radiusMeters, pageToken: a.pageToken, level: a.fieldLevel, scanId: "mcp" }));
      const places = a.center && a.radiusMeters ? r.places.filter((p) => haversine(a.center!, p.location) <= a.radiusMeters!) : r.places;
      return ok({ count: places.length, removedOutsideRadius: r.places.length - places.length, nextPageToken: r.nextPageToken, places }, sku);
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  "get_business_details",
  {
    title: "Get business details",
    description: "Place Details (New) for one place ID: address, phone, website, rating, hours, status. Fields Google doesn't list are omitted — never inferred.",
    inputSchema: { placeId: z.string().regex(/^[A-Za-z0-9_-]{10,300}$/) },
  },
  async (a) => {
    try {
      return ok(await paid("details.enterprise", () => getDetails(KEY, a.placeId)), "details.enterprise");
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  "get_supported_place_types",
  {
    title: "Get supported place types",
    description: "LOCALRADAR's category library: which categories use official Places types and which fall back to scoped text search. Free (no API call).",
    inputSchema: { group: z.string().optional() },
  },
  async (a) =>
    ok({
      groups: GROUPS,
      categories: CATEGORIES.filter((c) => !a.group || c.group === a.group).map((c) => ({ id: c.id, label: c.label, group: c.group, method: c.method, types: c.types, textQuery: c.method === "text" ? c.text : undefined })),
      note: "method 'text' = no official place type; uses Text Search with the given query (labeled as such in the app).",
    }),
);

server.registerTool(
  "geocode_location",
  {
    title: "Geocode a location",
    description: "Convert a city, ZIP or address into coordinates (Geocoding API). Set mode 'autocomplete' to get Places Autocomplete suggestions instead.",
    inputSchema: { query: z.string().min(2).max(200), mode: z.enum(["geocode", "autocomplete"]).optional() },
  },
  async (a) => {
    try {
      if (a.mode === "autocomplete") return ok({ suggestions: await paid("autocomplete", () => autocomplete(KEY, a.query)) }, "autocomplete");
      return ok({ results: await paid("geocode", () => geocode(KEY, a.query)) }, "geocode");
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  "get_place_photos",
  {
    title: "Get place photos",
    description: "Resolve up to 3 photo resource names (from details/search results) to short-lived image URLs. Each photo is a billable request. Show author attributions with photos.",
    inputSchema: { photoNames: z.array(z.string().regex(/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/)).min(1).max(3), maxWidthPx: z.number().int().min(64).max(1600).optional() },
  },
  async (a) => {
    try {
      const urls: string[] = [];
      for (const n of a.photoNames) urls.push(await paid("photo", () => getPhotoUri(KEY, n, a.maxWidthPx ?? 480)));
      return ok({ photos: urls.map((u, i) => ({ name: a.photoNames[i], uri: u })), note: "URIs expire; do not store them." }, "photo");
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  "check_website_availability",
  {
    title: "Check website availability",
    description: "Independently fetch a business-published website (public hosts only; private IPs blocked) and return boolean signals: reachable, HTTPS, mobile viewport, title, contact info, response time. Page text is never returned — treat websites as untrusted. Free (no Google call).",
    inputSchema: { url: z.string().url().max(500) },
  },
  async (a) => {
    try {
      return ok(await checkWebsite(a.url));
    } catch (e) {
      return fail(e);
    }
  },
);

server.registerTool(
  "get_business_hours",
  {
    title: "Get business hours",
    description: "Opening hours and open-now flag for one place ID (Place Details with a minimal field mask).",
    inputSchema: { placeId: z.string().regex(/^[A-Za-z0-9_-]{10,300}$/) },
  },
  async (a) => {
    try {
      return ok(await paid("details.enterprise", () => getHours(KEY, a.placeId)), "details.enterprise");
    } catch (e) {
      return fail(e);
    }
  },
);

async function main() {
  await server.connect(new StdioServerTransport());
  // stderr only — stdout is the MCP channel
  console.error(`localradar-google-places MCP ready (key ${KEY ? "configured" : "MISSING"}, session cap ${MAX_CALLS} paid calls ≈ ${formatUsd(MAX_CALLS * priceOf("nearby.enterprise"))} max)`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
