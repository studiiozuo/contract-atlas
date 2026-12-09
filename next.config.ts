import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server-only packages that should not be bundled into client code.
  serverExternalPackages: ["docx"],
  // The platform covers federal government contracts only (Department of Defense and civilian agencies).
  async redirects() {
    return [
      // The app opens on the Live Feed; the Command Center lives at /command.
      { source: "/", destination: "/feed", permanent: false },
      ...["/state", "/municipal", "/corporate", "/subcontracting"].map((source) => ({ source, destination: "/feed", permanent: false })),
    ];
  },
};

export default nextConfig;
