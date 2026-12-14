// Export PRINT ARTWORK (separate from mockups) for every product × colourway.
// Output: artwork/drop-001/<sku>-<product>/<colour>-<chest|back>.svg
// Text is live (Anton / JetBrains Mono / Space Grotesk). Before sending to a
// supplier: open in a vector tool, convert text to outlines, and export at the
// supplier's print-area size (e.g. 300 DPI PNG with transparent background).
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
await import(join(root, "preview/assets/js/data.js"));
await import(join(root, "preview/assets/js/mockups.js"));
const { PRODUCTS } = globalThis.BC_DATA, { artworkSVG } = globalThis.BC_MOCKUPS;
const sides = { tee: ["chest", "back"], hoodie: ["chest", "back"], robe: ["chest", "back"], cap: ["chest", "back"] };
let n = 0; const manifest = [];
for (const p of PRODUCTS) {
  const dir = join(root, "artwork/drop-001", `${p.sku}-${p.id}`); mkdirSync(dir, { recursive: true });
  for (const c of p.colors) for (const side of sides[p.type]) {
    const file = `${c.id}-${side}.svg`;
    writeFileSync(join(dir, file), `<?xml version="1.0" encoding="UTF-8"?>\n<!-- BATHTUB CEOs · ${p.name} · ${c.name} blank · ${side} print · DRAFT artwork — not approved for production -->\n` + artworkSVG(p.art, side, c, { px: side === "back" ? 3600 : 3600 }));
    manifest.push({ sku: p.sku, product: p.name, colour: c.name, placement: side === "chest" ? (p.type === "cap" ? "front panel (embroidery)" : p.type === "robe" ? "pocket (embroidery)" : "front chest") : (p.type === "cap" ? "back (embroidery)" : "full back"), file: `drop-001/${p.sku}-${p.id}/${file}`, status: "draft" }); n++;
  }
}
writeFileSync(join(root, "artwork/manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`exported ${n} print artwork files → artwork/drop-001`);
