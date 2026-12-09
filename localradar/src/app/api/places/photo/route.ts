import { NextResponse } from "next/server";
import { getPhotoUri, SKU } from "@/lib/places/core";
import { env } from "@/lib/server/env";
import { errorResponse, requireCaller } from "@/lib/server/http";
import { paid } from "@/lib/server/paid";

/** Resolves a Places photo server-side (keeps the API key private) and redirects the
 * browser to Google's short-lived image URL. */
export async function GET(req: Request) {
  try {
    const { userId } = await requireCaller(req);
    const sp = new URL(req.url).searchParams;
    const name = sp.get("name") ?? "";
    const w = Number(sp.get("w") ?? 480) || 480;
    const { value } = await paid({ sku: SKU.photo, key: `photo|${name}|${w}`, userId }, () => getPhotoUri(env.placesKey, name, w));
    return NextResponse.redirect(value, { status: 302, headers: { "Cache-Control": "private, max-age=300" } });
  } catch (e) {
    return errorResponse(e);
  }
}
