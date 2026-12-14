import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db, now } from "@/lib/db";
import type { ChannelListing, ListingPayload, Product } from "@/lib/types";
import { requestPublish, validateForPublish } from "@/lib/services/commerce";
import { enqueue } from "@/lib/agents/queue";
import { signedAssetPath } from "@/lib/storage";
import { audit } from "@/lib/services/events";
import { ADAPTERS } from "@/lib/channels";

export const GET = route(async (req) => {
  await requireRole("viewer");
  const pid = req.nextUrl.searchParams.get("product");
  const [listings, products] = await Promise.all([db.list<ChannelListing>("channel_listings"), db.list<Product>("products")]);
  const rows = listings.filter((l) => !pid || l.productId === pid).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const configured = Object.fromEntries(await Promise.all(Object.values(ADAPTERS).map(async (a) => [a.channel, await a.configured()])));
  return {
    configured,
    listings: await Promise.all(
      rows.map(async (l) => {
        const p = products.find((x) => x.id === l.productId);
        return { ...l, productName: p?.name, sku: p?.sku, productStatus: p?.status, imageUrl: l.payload.imageAssetIds[0] ? await signedAssetPath(l.payload.imageAssetIds[0], { ttlSec: 6 * 3600 }) : undefined };
      }),
    ),
  };
});

export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ action: "validate" | "publish" | "draft" | "pause" | "update" | "retry"; ids?: string[]; id?: string; payload?: Partial<ListingPayload> }>(req);
  const ids = b.ids ?? (b.id ? [b.id] : []);
  if (!ids.length) throw new HttpError(400, "No listing selected");
  const results: { id: string; ok: boolean; error?: string; failed?: { label: string; detail?: string }[] }[] = [];
  for (const id of ids) {
    try {
      const l = await db.get<ChannelListing>("channel_listings", id);
      if (!l) throw new Error("Listing not found");
      if (b.action === "update") {
        if (["live", "publishing"].includes(l.status)) throw new Error("Pause the live listing before editing (edits are not pushed to live listings automatically)");
        await db.upsert("channel_listings", { ...l, payload: { ...l.payload, ...b.payload, price: Number(b.payload?.price ?? l.payload.price) }, updatedAt: now() });
        await audit(actorOf(u), "listing.updated", { kind: "listing", id });
        results.push({ id, ok: true });
      } else if (b.action === "validate") {
        const checks = await validateForPublish(l, true);
        await db.upsert("channel_listings", { ...l, validation: checks, updatedAt: now() });
        results.push({ id, ok: checks.every((c) => c.passed), failed: checks.filter((c) => !c.passed) });
      } else if (b.action === "pause") {
        await enqueue("listing.pause", { listingId: id }, { entity: { kind: "listing", id }, label: `Pause on ${ADAPTERS[l.channel].label}` });
        results.push({ id, ok: true });
      } else {
        const r = await requestPublish(id, actorOf(u), b.action !== "draft");
        results.push(r.ok ? { id, ok: true } : { id, ok: false, error: "Validation failed", failed: r.failed });
      }
    } catch (e) {
      results.push({ id, ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { results };
});
