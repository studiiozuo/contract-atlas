import { placeLocation } from "@/lib/places/core";
import { env } from "@/lib/server/env";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { paid } from "@/lib/server/paid";

export async function GET(req: Request) {
  try {
    const { userId } = await requireCaller(req);
    const sp = new URL(req.url).searchParams;
    const id = sp.get("id") ?? "";
    const { value } = await paid({ sku: "details.essentials", key: `loc|${id}`, userId }, () => placeLocation(env.placesKey, id, sp.get("session") ?? undefined));
    return json(value);
  } catch (e) {
    return errorResponse(e);
  }
}
