import { getDetails, SKU } from "@/lib/places/core";
import { env } from "@/lib/server/env";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { paid } from "@/lib/server/paid";

export async function GET(req: Request) {
  try {
    const { userId } = await requireCaller(req);
    const id = new URL(req.url).searchParams.get("id") ?? "";
    const { value, cached } = await paid({ sku: SKU.details, key: `details|${id}`, approval: req.headers.get("x-lr-approval"), userId }, () => getDetails(env.placesKey, id));
    return json({ details: value, cached });
  } catch (e) {
    return errorResponse(e);
  }
}
