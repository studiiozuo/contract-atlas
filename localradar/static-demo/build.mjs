// Builds a self-contained, demo-only copy of the LOCALRADAR UI into static-demo/dist.
// Usage: node static-demo/build.mjs
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "static-demo", "dist");
await mkdir(out, { recursive: true });

await build({
  entryPoints: [path.join(root, "static-demo", "main.tsx")],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2020",
  jsx: "automatic",
  outfile: path.join(out, "app.js"),
  alias: { "@": path.join(root, "src") },
  loader: { ".svg": "dataurl" },
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY": '""',
    "process.env.NEXT_PUBLIC_GOOGLE_MAP_ID": '""',
    "process.env.NEXT_PUBLIC_SUPABASE_URL": '""',
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '""',
  },
  banner: { js: "var process=globalThis.process||{env:{NODE_ENV:'production'}};" },
  logLevel: "warning",
});

const cssIn = path.join(root, "src", "app", "globals.css");
const css = await postcss([tailwind({ base: root })]).process(await readFile(cssIn, "utf8"), { from: cssIn });
await writeFile(path.join(out, "app.css"), css.css);
for (const f of ["app.html", "index.html"]) await copyFile(path.join(root, "static-demo", f), path.join(out, f));
console.log("built", out);
