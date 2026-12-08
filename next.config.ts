import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server-only packages that should not be bundled into client code.
  serverExternalPackages: ["docx"],
  // The platform covers federal government contracts only (Department of Defense and civilian agencies).
  async redirects() {
    return ["/state", "/municipal", "/corporate", "/subcontracting"].map((source) => ({ source, destination: "/feed", permanent: false }));
  },
};

export default nextConfig;
