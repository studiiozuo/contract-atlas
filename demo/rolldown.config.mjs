// Two bundles for the shareable demo page:
//  - out/engine.js: the app's scoring, financial and feed code, run in the browser (window.Atlas)
//  - out/snapshot.mjs: turns raw SAM.gov notices into feed items (run with node)
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const alias = { "server-only": path.join(here, "server-only-stub.ts"), "@": path.join(here, "../src") };

export default [
  {
    input: path.join(here, "engine-entry.ts"),
    resolve: { alias },
    output: { file: path.join(here, "out/engine.js"), format: "iife", name: "Atlas", minify: true },
  },
  {
    input: path.join(here, "snapshot.ts"),
    platform: "node",
    resolve: { alias },
    output: { file: path.join(here, "out/snapshot.mjs"), format: "esm" },
  },
];
