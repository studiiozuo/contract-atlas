import { z } from "zod";
import { searchText, SKU } from "@/lib/places/core";
import { env } from "@/lib/server/env";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { paid } from "@/lib/server/paid";

const Body = z.object({
  query: z.string().min(2).max(200),
  center: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
  radiusM: z.number().min(50).max(50000).optional(),
  pageToken: z.string().max(2000).optional(),
  level: z.enum(["basic", "contact"]).default("contact"),
  scanId: z.string().max(60).default("adhoc"),
});

export async function POST(req: Request) {
  try {
    const { userId } = await requireCaller(req);
    const b = Body.parse(await req.json());
    const key = `text|${b.query.toLowerCase()}|${b.center ? `${b.center.lat.toFixed(5)},${b.center.lng.toFixed(5)}` : ""}|${b.radiusM ?? ""}|${b.pageToken ?? ""}|${b.level}`;
    const { value, cached } = await paid({ sku: SKU.text(b.level), key, approval: req.headers.get("x-lr-approval"), userId }, () =>
      searchText(env.placesKey, { ...b }),
    );
    return json({ places: value.places.map((p) => ({ ...p, scanId: b.scanId })), nextPageToken: value.nextPageToken, cached });
  } catch (e) {
    return errorResponse(e);
  }
}
