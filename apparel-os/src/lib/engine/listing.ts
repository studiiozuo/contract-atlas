// Platform-specific listing builders + pre-publish validation. Pure functions; adapters do the I/O.
import type { Channel, ListingPayload, Product } from "../types";

export const CHANNEL_LIMITS: Record<Channel, { title: number; tags: number; tagLen: number }> = {
  etsy: { title: 140, tags: 13, tagLen: 20 }, // Etsy Open API v3 listing limits
  shopify: { title: 255, tags: 250, tagLen: 255 },
  woocommerce: { title: 200, tags: 30, tagLen: 50 },
};

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");
const uniq = (a: string[]) => [...new Set(a.map((x) => x.trim()).filter(Boolean))];

export function buildListing(channel: Channel, p: Product, opts: { brand: string; disclosures: { ai: string; production: string }; garmentName: string }): ListingPayload {
  const lim = CHANNEL_LIMITS[channel];
  const baseTitle = `${p.name} Graphic T-Shirt`;
  const kw = uniq([...p.seoKeywords, "graphic tee", "graphic t-shirt", "unisex shirt", "streetwear"]);
  const title =
    channel === "etsy"
      ? clip(`${baseTitle} | ${kw.slice(0, 3).map((k) => k.replace(/\b\w/g, (m) => m.toUpperCase())).join(" | ")}`, lim.title)
      : clip(`${p.name} — ${opts.garmentName}`, lim.title);
  const tags = uniq(kw.map((t) => t.toLowerCase().replace(/[^a-z0-9 '\-]/g, "").slice(0, lim.tagLen))).slice(0, lim.tags);
  const sizeLine = p.sizeChart.length ? `\n\nSize chart (inches): ${p.sizeChart.map((s) => `${s.size} ${s.chestIn}"×${s.lengthIn}"`).join(" · ")}` : "";
  const disclosures = [opts.disclosures.production, opts.disclosures.ai].filter(Boolean);
  const description = `${p.description}\n\nGarment: ${opts.garmentName}. Sizes ${p.sizes.join(", ")}. Colors: ${p.colors.map((c) => c.name).join(", ")}.${sizeLine}\n\n${disclosures.join("\n")}`;
  return {
    title,
    description,
    tags,
    category: channel === "etsy" ? "Clothing > Gender-Neutral Adult Clothing > Tops & Tees > T-shirts" : "Apparel > T-Shirts",
    price: p.retailPrice,
    seoTitle: clip(`${p.name} Graphic Tee | ${opts.brand}`, 70),
    seoDescription: clip(p.description.replace(/\s+/g, " "), 160),
    imageAssetIds: p.imageAssetIds,
    sizes: p.sizes,
    colors: p.colors.map((c) => c.name),
    shippingNote: "Printed to order by our production partner. Ships in 3–7 business days.",
    disclosures,
  };
}

export interface ValidationItem { label: string; passed: boolean; detail?: string }
export function validateListing(channel: Channel, l: ListingPayload): ValidationItem[] {
  const lim = CHANNEL_LIMITS[channel];
  return [
    { label: "Title length", passed: l.title.length > 10 && l.title.length <= lim.title, detail: `${l.title.length}/${lim.title}` },
    { label: "Tag limits", passed: l.tags.length <= lim.tags && l.tags.every((t) => t.length <= lim.tagLen), detail: `${l.tags.length}/${lim.tags} tags` },
    { label: "Price set", passed: l.price > 0, detail: `$${l.price.toFixed(2)}` },
    { label: "Images", passed: l.imageAssetIds.length > 0, detail: `${l.imageAssetIds.length} image(s)` },
    { label: "Variations", passed: l.sizes.length > 0 && l.colors.length > 0, detail: `${l.sizes.length} sizes × ${l.colors.length} colors` },
    { label: "Production-partner disclosure", passed: l.disclosures.some((d) => /partner|print/i.test(d)), detail: channel === "etsy" ? "Etsy requires production partners to be declared" : undefined },
  ];
}
