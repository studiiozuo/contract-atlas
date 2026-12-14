import { route, body, actorOf } from "@/lib/api";
import { HttpError, requireRole } from "@/lib/auth";
import { listGarments, saveGarment } from "@/lib/services/catalog";
import { newId, now, db } from "@/lib/db";
import type { SupplierProduct } from "@/lib/types";
import { audit } from "@/lib/services/events";
import { saveSettings } from "@/lib/services/settings";

export const GET = route(async () => {
  await requireRole("viewer");
  return { garments: await listGarments() };
});
export const POST = route(async (req) => {
  const u = await requireRole("owner");
  const b = await body<{ garment?: Partial<SupplierProduct>; verify?: boolean; makeDefault?: boolean; remove?: string }>(req);
  if (b.remove) {
    await db.remove("supplier_products", b.remove);
    return { ok: true };
  }
  if (!b.garment?.name) throw new HttpError(400, "Garment name required");
  const existing = b.garment.id ? (await listGarments()).find((g) => g.id === b.garment!.id) : undefined;
  const g: SupplierProduct = {
    id: existing?.id ?? newId("gar_"),
    supplier: "tapstitch",
    supplierProductId: "",
    garmentType: "standard_tee",
    colors: [],
    sizes: [],
    printAreas: [{ placement: "front", widthIn: 12, heightIn: 16, dpi: 300 }],
    baseCost: 0,
    shippingCost: 0,
    sizeChart: [],
    verified: false,
    sourceNote: "Entered by operator from the Tapstitch dashboard",
    ...existing,
    ...b.garment,
    name: b.garment.name,
    updatedAt: now(),
  } as SupplierProduct;
  try {
    const saved = await saveGarment(g, actorOf(u), b.verify);
    if (b.makeDefault) await saveSettings({ defaultGarmentId: saved.id });
    await audit(actorOf(u), b.verify ? "garment.verified" : "garment.saved", undefined, `${saved.name} ${saved.supplierProductId}`);
    return { garment: saved };
  } catch (e) {
    throw new HttpError(400, e instanceof Error ? e.message : String(e));
  }
});
