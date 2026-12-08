import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server-only packages that should not be bundled into client code.
  serverExternalPackages: ["docx"],
  // The platform focuses on Department of Defense / federal government contracts only.
  async redirects() {
    return ["/federal", "/state", "/municipal", "/corporate", "/subcontracting"].map((source) => ({ source, destination: "/feed", permanent: false }));
  },
};

export default nextConfig;
