import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db, now } from "@/lib/db";
import type { ChannelListing, Design, Product, SupplierMapping } from "@/lib/types";
import { signedAssetPath } from "@/lib/storage";
import { contribution } from "@/lib/engine/finance";
import { upsertDraftListing } from "@/lib/services/commerce";
import { listGarments } from "@/lib/services/catalog";
import { audit } from "@/lib/services/events";
import { CHANNELS } from "@/lib/channels";

export const GET = route<{ id: string }>(async (_r, { id }) => {
  await requireRole("viewer");
  const p = await db.get<Product>("products", id);
  if (!p) throw new HttpError(404, "Product not found");
  const images = await Promise.all(p.imageAssetIds.map(async (a) => ({ id: a, url: await signedAssetPath(a, { ttlSec: 6 * 3600 }) })));
  const listings = (await db.list<ChannelListing>("channel_listings")).filter((l) => l.productId === id);
  const mapping = (await db.list<SupplierMapping>("supplier_mappings")).find((m) => m.productId === id && m.versionId === p.versionId) ?? null;
  const design = await db.get<Design>("designs", p.designId);
  const garment = (await listGarments()).find((g) => g.id === p.garmentId);
  return { product: p, images, listings, mapping, design, garment };
});

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const u = await requireRole("editor");
  const p = await db.get<Product>("products", id);
  if (!p) throw new HttpError(404, "Product not found");
  const b = await body<{ name?: string; retailPrice?: number; description?: string; seoKeywords?: string[]; rebuildListings?: boolean }>(req);
  const retail = b.retailPrice !== undefined ? Math.max(1, Number(b.retailPrice)) : p.retailPrice;
  const next: Product = { ...p, name: b.name?.trim() || p.name, description: b.description ?? p.description, seoKeywords: b.seoKeywords ?? p.seoKeywords, retailPrice: retail, contribution: contribution(retail, p.productionCost, p.shippingCost, p.feesPct), variants: p.variants.map((v) => ({ ...v, price: ["2XL", "3XL"].includes(v.size) ? +(retail + 3).toFixed(2) : retail })), updatedAt: now() };
  await db.upsert("products", next);
  if (b.rebuildListings) {
    for (const l of (await db.list<ChannelListing>("channel_listings")).filter((x) => x.productId === id && ["draft", "failed"].includes(x.status))) await db.remove("channel_listings", l.id);
    for (const ch of CHANNELS) await upsertDraftListing(next, ch);
  }
  await audit(actorOf(u), "product.updated", { kind: "product", id }, Object.keys(b).join(", "));
  return { ok: true };
});
