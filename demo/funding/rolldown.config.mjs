// Interactive demo bundle: node demo/funding/build.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "../../src");
const shim = (f) => path.join(here, "shims", f);
// Swap server-only modules by their resolved path, whichever specifier imports them.
const swaps = {
  [path.join(src, "lib/db/index.ts")]: shim("db.ts"),
  [path.join(src, "lib/ai/claude.ts")]: shim("claude.ts"),
  [path.join(src, "lib/funding/heartbeat.ts")]: shim("heartbeat.ts"),
  [path.join(src, "lib/funding/gmail.ts")]: shim("gmail.ts"),
};
export default {
  input: path.join(here, "entry.tsx"),
  resolve: { alias: { "server-only": path.join(here, "../server-only-stub.ts"), "next/server": shim("next-server.ts"), "node:crypto": shim("crypto.ts"), "@": src } },
  transform: { jsx: "react-jsx", define: { "process.env.NODE_ENV": '"production"' } },
  plugins: [
    {
      name: "server-swaps",
      async resolveId(source, importer, opts) {
        if (!importer || source.startsWith("\0")) return null;
        const r = await this.resolve(source, importer, { ...opts, skipSelf: true });
        return r && swaps[r.id] ? swaps[r.id] : null;
      },
    },
  ],
  output: { file: path.join(here, "out/app.js"), format: "iife", minify: true, banner: "var process={env:{NODE_ENV:\"production\"}};" },
};
