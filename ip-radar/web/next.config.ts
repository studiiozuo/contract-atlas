import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // This app lives inside another repository; pin the root so the parent project's files are never picked up.
  turbopack: { root: path.join(__dirname) },
};

export default nextConfig;
