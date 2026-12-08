import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server-only packages that should not be bundled into client code.
  serverExternalPackages: ["docx"],
};

export default nextConfig;
