import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @sp/db ships TypeScript source; compile it with the app.
  transpilePackages: ["@sp/db"],
  // Native / engine packages must stay out of the server bundle.
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3", "@prisma/client"],
  webpack(config) {
    // Workspace packages use NodeNext-style "./x.js" imports that point at .ts files.
    config.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"], ".mjs": [".mts", ".mjs"] };
    return config;
  },
};

export default nextConfig;
