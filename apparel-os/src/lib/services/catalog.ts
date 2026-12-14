import "server-only";
// Supplier garment catalog (Tapstitch). There is no public Tapstitch API, so garments are maintained by the
// operator from the Tapstitch dashboard. Seeded templates are UNVERIFIED and carry no supplier product ID;
// nothing is fulfillment-ready until a garment is verified and its mapping is confirmed.
import { db, now } from "../db";
import type { PrintArea, SupplierProduct } from "../types";

const SIZES = ["S", "M", "L", "XL", "2XL", "3XL"];
const CHART = (base: number, len: number, step = 2) => SIZES.map((s, i) => ({ size: s, chestIn: base + i * step, lengthIn: len + i }));
const AREAS = (w: number, h: number): PrintArea[] => [
  { placement: "front", widthIn: w, heightIn: h, dpi: 300 },
  { placement: "back", widthIn: w, heightIn: h, dpi: 300 },
  { placement: "chest", widthIn: 4, heightIn: 4.8, dpi: 300 },
];
const NOTE = "Template values — replace with the exact cost, colours, sizes and print area from your Tapstitch product page, enter the Tapstitch product ID, then mark verified.";

export const GARMENT_TEMPLATES: SupplierProduct[] = [
  { id: "gar_standard", supplier: "tapstitch", supplierProductId: "", name: "Standard Unisex Tee (template)", garmentType: "standard_tee", colors: [{ name: "Black", hex: "#1C1C1E" }, { name: "White", hex: "#FFFFFF" }, { name: "Navy", hex: "#1F2A44" }, { name: "Sand", hex: "#E9E1CF" }], sizes: SIZES, printAreas: AREAS(15, 18), baseCost: 12, shippingCost: 5, sizeChart: CHART(18, 28), verified: false, sourceNote: NOTE, updatedAt: new Date(0).toISOString() },
  { id: "gar_heavy", supplier: "tapstitch", supplierProductId: "", name: "Heavyweight Tee (template)", garmentType: "heavyweight_tee", colors: [{ name: "Black", hex: "#141414" }, { name: "Bone", hex: "#EDE6D6" }, { name: "Forest", hex: "#2F4A3A" }], sizes: SIZES, printAreas: AREAS(15, 18), baseCost: 15, shippingCost: 5.5, sizeChart: CHART(20, 28), verified: false, sourceNote: NOTE, updatedAt: new Date(0).toISOString() },
  { id: "gar_oversized", supplier: "tapstitch", supplierProductId: "", name: "Oversized Drop-Shoulder Tee (template)", garmentType: "oversized_tee", colors: [{ name: "Washed Black", hex: "#2B2B2D" }, { name: "Cream", hex: "#F1EBDD" }, { name: "Olive", hex: "#B9B08F" }], sizes: SIZES.slice(0, 5), printAreas: AREAS(15, 18), baseCost: 17, shippingCost: 6, sizeChart: CHART(23, 28.5, 2.5), verified: false, sourceNote: NOTE, updatedAt: new Date(0).toISOString() },
];

export async function listGarments(): Promise<SupplierProduct[]> {
  const stored = await db.list<SupplierProduct>("supplier_products");
  if (!stored.length) {
    await db.upsertMany("supplier_products", GARMENT_TEMPLATES);
    return GARMENT_TEMPLATES;
  }
  return stored.sort((a, b) => a.name.localeCompare(b.name));
}
export async function getGarment(id?: string): Promise<SupplierProduct> {
  const all = await listGarments();
  return all.find((g) => g.id === id) ?? all.find((g) => g.verified) ?? all[0];
}
export function areaFor(g: SupplierProduct, placement: PrintArea["placement"]): PrintArea {
  return g.printAreas.find((a) => a.placement === placement) ?? g.printAreas[0];
}
export async function saveGarment(g: SupplierProduct, actor: string, verify?: boolean) {
  const next: SupplierProduct = { ...g, updatedAt: now() };
  if (verify !== undefined) {
    if (verify && !next.supplierProductId.trim()) throw new Error("Enter the Tapstitch product ID before verifying");
    next.verified = verify;
    next.verifiedAt = verify ? now() : undefined;
    next.verifiedBy = verify ? actor : undefined;
  }
  await db.upsert("supplier_products", next);
  return next;
}
