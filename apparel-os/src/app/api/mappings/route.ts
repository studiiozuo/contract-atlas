import { route, body, actorOf } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Channel, Product, SupplierMapping } from "@/lib/types";
import { verifyMapping } from "@/lib/services/commerce";
import { signedAssetPath } from "@/lib/storage";
import { listGarments } from "@/lib/services/catalog";

export const GET = route(async () => {
  await requireRole("viewer");
  const [maps, products, garments] = await Promise.all([db.list<SupplierMapping>("supplier_mappings"), db.list<Product>("products"), listGarments()]);
  return {
    mappings: await Promise.all(
      maps.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(async (m) => {
        const p = products.find((x) => x.id === m.productId);
        return {
          ...m,
          productName: p?.name,
          sku: p?.sku,
          imageUrl: p?.imageAssetIds[0] ? await signedAssetPath(p.imageAssetIds[0], { ttlSec: 6 * 3600 }) : undefined,
          printFileUrl: m.printFileAssetId ? await signedAssetPath(m.printFileAssetId, { ttlSec: 6 * 3600, download: `${p?.sku ?? m.id}-print.png` }) : undefined,
          garment: garments.find((g) => g.id === m.garmentId),
        };
      }),
    ),
  };
});
export const POST = route(async (req) => {
  const u = await requireRole("editor");
  const b = await body<{ id: string; tapstitchRef: string; checks: boolean[]; channels: Channel[]; notes?: string }>(req);
  return { mapping: await verifyMapping({ mappingId: b.id, tapstitchRef: b.tapstitchRef ?? "", checks: b.checks ?? [], channels: b.channels ?? [], actor: actorOf(u), notes: b.notes }) };
});
