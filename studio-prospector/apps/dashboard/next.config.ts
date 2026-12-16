import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The e2e suite runs its own server against a throwaway database; keep its build apart.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The pnpm workspace root (the repo above has its own lockfile).
  outputFileTracingRoot: path.resolve(__dirname, "../.."),
  // @sp/db ships TypeScript source; compile it with the app.
  transpilePackages: ["@sp/db", "@sp/sender"],
  // Native / engine packages must stay out of the server bundle.
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3", "@prisma/client"],
  webpack(config) {
    // Workspace packages use NodeNext-style "./x.js" imports that point at .ts files.
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"], ".mjs": [".mts", ".mjs"] };
    return config;
  },
};

export default nextConfig;
