import { route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { ChannelListing, Product, SupplierMapping } from "@/lib/types";
import { signedAssetPath } from "@/lib/storage";

export const GET = route(async (req) => {
  await requireRole("viewer");
  const status = req.nextUrl.searchParams.get("status");
  const [products, listings, mappings] = await Promise.all([db.list<Product>("products"), db.list<ChannelListing>("channel_listings"), db.list<SupplierMapping>("supplier_mappings")]);
  const list = products.filter((p) => !status || p.status === status).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    products: await Promise.all(
      list.map(async (p) => ({
        ...p,
        imageUrl: p.imageAssetIds[0] ? await signedAssetPath(p.imageAssetIds[0], { ttlSec: 6 * 3600 }) : undefined,
        listings: listings.filter((l) => l.productId === p.id).map((l) => ({ id: l.id, channel: l.channel, status: l.status, liveUrl: l.liveUrl })),
        mapping: mappings.find((m) => m.productId === p.id && m.versionId === p.versionId)?.status ?? "none",
      })),
    ),
  };
});
