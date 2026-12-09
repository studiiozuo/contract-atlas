import { autocomplete, SKU } from "@/lib/places/core";
import { lookupPlace } from "@/lib/gazetteer";
import { env, hasPlaces } from "@/lib/server/env";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { paid } from "@/lib/server/paid";

export async function GET(req: Request) {
  try {
    const sp = new URL(req.url).searchParams;
    const q = (sp.get("q") ?? "").trim().slice(0, 120);
    if (q.length < 3) return json({ suggestions: [], source: "none" });
    if (sp.get("mode") !== "live" || !hasPlaces()) {
      return json({ suggestions: lookupPlace(q).map((r) => ({ label: r.label, location: r.location })), source: "builtin" });
    }
    const { userId } = await requireCaller(req);
    const { value } = await paid({ sku: SKU.autocomplete, key: `ac|${q.toLowerCase()}`, userId }, () => autocomplete(env.placesKey, q, sp.get("session") ?? undefined));
    return json({ suggestions: value, source: "google" });
  } catch (e) {
    return errorResponse(e);
  }
}
