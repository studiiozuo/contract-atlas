import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native renderer + server SDKs stay out of the client/server bundles.
  serverExternalPackages: ["@resvg/resvg-js"],
  // Ship the bundled OFL fonts with every serverless function that renders artwork.
  outputFileTracingIncludes: { "/**": ["./assets/fonts/**"] },
  images: { unoptimized: true },
  turbopack: { root: process.cwd(), rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } } },
};

export default nextConfig;
