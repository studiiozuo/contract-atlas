import { getHours, SKU } from "@/lib/places/core";
import { env } from "@/lib/server/env";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { paid } from "@/lib/server/paid";

export async function GET(req: Request) {
  try {
    const { userId } = await requireCaller(req);
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const { value } = await paid({ sku: SKU.hours, key: `hours|${id}`, userId }, () => getHours(env.placesKey, id));
    return json(value);
  } catch (e) {
    return errorResponse(e);
  }
}
