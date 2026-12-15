// WooCommerce product CSV (built-in importer: Products → Import).
// Every product is a DRAFT ("Published" = 0) variable product with
// Colour × Size variations. Stock is NOT managed and stock status is
// "outofstock" so nothing can be bought until a supplier is validated and the
// founder approves publication.
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
await import(join(root, "preview/assets/js/data.js"));
const { PRODUCTS } = globalThis.BC_DATA;
const cols = ["Type", "SKU", "Parent", "Name", "Published", "Is featured?", "Visibility in catalog", "Short description", "Description", "Tax status", "In stock?", "Stock", "Regular price", "Categories", "Tags", "Attribute 1 name", "Attribute 1 value(s)", "Attribute 1 visible", "Attribute 1 global", "Attribute 2 name", "Attribute 2 value(s)", "Attribute 2 visible", "Attribute 2 global", "Meta: _bc_supplier_status", "Meta: _bc_approval_status", "Meta: _bc_art_id"];
const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const cat = { tee: "Drop 001 > Tees", hoodie: "Drop 001 > Hoodies", robe: "Drop 001 > Loungewear", cap: "Drop 001 > Headwear" };
const rows = [];
for (const p of PRODUCTS) {
  const colours = p.colors.map((c) => c.name).join(", "), sizes = p.sizes.join(", ");
  const desc = `${p.tagline} Part of Drop 001 — The Office Is Everywhere. DRAFT: blank, print method, materials and care to be confirmed with the supplier before publication.`;
  rows.push({ Type: "variable", SKU: p.sku, Name: p.name, Published: 0, "Is featured?": p.featured ? 1 : 0, "Visibility in catalog": "visible", "Short description": p.tagline, Description: desc, "Tax status": "taxable", "In stock?": 0, "Regular price": "", Categories: cat[p.type], Tags: `drop-001, ${p.status}`, "Attribute 1 name": "Colour", "Attribute 1 value(s)": colours, "Attribute 1 visible": 1, "Attribute 1 global": 1, "Attribute 2 name": "Size", "Attribute 2 value(s)": sizes, "Attribute 2 visible": 1, "Attribute 2 global": 1, "Meta: _bc_supplier_status": "unconfirmed", "Meta: _bc_approval_status": p.status, "Meta: _bc_art_id": p.art });
  for (const c of p.colors) for (const s of p.sizes) rows.push({ Type: "variation", SKU: `${p.sku}-${c.id.slice(0, 3).toUpperCase()}-${s.replace(/[^A-Z0-9]/gi, "")}`, Parent: p.sku, Name: `${p.name} - ${c.name}, ${s}`, Published: 0, "In stock?": 0, "Regular price": p.price, "Tax status": "taxable", "Attribute 1 name": "Colour", "Attribute 1 value(s)": c.name, "Attribute 1 global": 1, "Attribute 2 name": "Size", "Attribute 2 value(s)": s, "Attribute 2 global": 1 });
}
writeFileSync(join(root, "woocommerce/drop-001-products-draft.csv"), [cols.join(","), ...rows.map((r) => cols.map((c) => q(r[c])).join(","))].join("\n") + "\n");
console.log(`wrote ${rows.length} rows (${PRODUCTS.length} draft parents) → woocommerce/drop-001-products-draft.csv`);
