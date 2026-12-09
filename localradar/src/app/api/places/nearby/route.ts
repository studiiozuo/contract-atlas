import { z } from "zod";
import { searchNearby, SKU } from "@/lib/places/core";
import { env } from "@/lib/server/env";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { paid } from "@/lib/server/paid";

const Body = z.object({
  center: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  radiusM: z.number().min(50).max(50000),
  includedTypes: z.array(z.string().regex(/^[a-z_]{2,60}$/)).min(1).max(10),
  level: z.enum(["basic", "contact"]).default("contact"),
  scanId: z.string().max(60).default("adhoc"),
  rank: z.enum(["DISTANCE", "POPULARITY"]).default("POPULARITY"),
});

export async function POST(req: Request) {
  try {
    const { userId } = await requireCaller(req);
    const b = Body.parse(await req.json());
    const key = `nearby|${b.center.lat.toFixed(5)},${b.center.lng.toFixed(5)}|${Math.round(b.radiusM)}|${[...b.includedTypes].sort().join(",")}|${b.level}|${b.rank}`;
    const { value, cached } = await paid({ sku: SKU.nearby(b.level), key, approval: req.headers.get("x-lr-approval"), userId }, () =>
      searchNearby(env.placesKey, { center: b.center, radiusM: b.radiusM, includedTypes: b.includedTypes, level: b.level, rank: b.rank, scanId: b.scanId }),
    );
    return json({ places: value.map((p) => ({ ...p, scanId: b.scanId })), cached, capped: value.length >= 20 });
  } catch (e) {
    return errorResponse(e);
  }
}
