// Compiles the app's Tailwind styles for the demo page: node demo/funding/css.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.join(here, "app.css");
const out = await postcss([tailwind({ base: path.join(here, "../..") })]).process(fs.readFileSync(from, "utf8"), { from });
fs.mkdirSync(path.join(here, "out"), { recursive: true });
fs.writeFileSync(path.join(here, "out/app.css"), out.css);
console.log("css", out.css.length);
