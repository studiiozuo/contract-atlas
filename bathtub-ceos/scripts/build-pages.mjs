// Assemble preview/*.html from src/pages + src/partials (<!-- @include name -->).
// Mirrors WordPress template parts (header.php / footer.php) for Phase Three.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const partial = (n) => readFileSync(join(root, "src/partials", `${n}.html`), "utf8");
for (const f of readdirSync(join(root, "src/pages")).filter((f) => f.endsWith(".html"))) {
  const html = readFileSync(join(root, "src/pages", f), "utf8").replace(/<!-- @include (\w+) -->/g, (_, n) => partial(n));
  writeFileSync(join(root, "preview", f), html);
  console.log("built preview/" + f);
}
