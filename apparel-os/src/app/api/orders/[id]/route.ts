import { route } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { FulfillmentEvent, Order, Product, SupplierMapping } from "@/lib/types";
import { signedAssetPath } from "@/lib/storage";

export const GET = route<{ id: string }>(async (_r, { id }) => {
  await requireRole("viewer");
  const o = await db.get<Order>("orders", id);
  if (!o) throw new HttpError(404, "Order not found");
  const events = (await db.list<FulfillmentEvent>("fulfillment_events")).filter((e) => e.orderId === id).sort((a, b) => a.at.localeCompare(b.at));
  const products = await db.list<Product>("products");
  const maps = await db.list<SupplierMapping>("supplier_mappings");
  const items = await Promise.all(
    o.items.map(async (it) => {
      const p = products.find((x) => x.id === it.productId);
      return { ...it, imageUrl: p?.imageAssetIds[0] ? await signedAssetPath(p.imageAssetIds[0]) : undefined, tapstitchRef: maps.find((m) => m.productId === p?.id && m.status === "verified")?.tapstitchProductRef, productionCost: p?.productionCost, shippingCost: p?.shippingCost };
    }),
  );
  return { order: { ...o, items }, events };
});
