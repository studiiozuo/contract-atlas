import { geocode, SKU } from "@/lib/places/core";
import { lookupPlace } from "@/lib/gazetteer";
import { env, hasPlaces } from "@/lib/server/env";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { paid } from "@/lib/server/paid";

/** ?q=…&mode=demo|live — demo mode and unconfigured servers use the built-in gazetteer. */
export async function GET(req: Request) {
  try {
    const sp = new URL(req.url).searchParams;
    const q = (sp.get("q") ?? "").trim().slice(0, 200);
    if (q.length < 2) return json({ results: [], source: "none" });
    if (sp.get("mode") !== "live" || !hasPlaces()) return json({ results: lookupPlace(q), source: "builtin" });
    const { userId } = await requireCaller(req);
    const { value } = await paid({ sku: SKU.geocode, key: `geo|${q.toLowerCase()}`, userId }, () => geocode(env.placesKey, q));
    return json({ results: value, source: "google" });
  } catch (e) {
    return errorResponse(e);
  }
}
