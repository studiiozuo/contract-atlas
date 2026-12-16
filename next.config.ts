import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server-only packages that should not be bundled into client code.
  serverExternalPackages: ["docx"],
  devIndicators: false,
  // The platform covers federal government contracts only (Department of Defense and civilian agencies).
  async redirects() {
    return [
      // The app opens on the Bathtub CEOs funding command center. Contract Atlas pages keep their own URLs.
      { source: "/", destination: "/funding", permanent: false },
      ...["/state", "/municipal", "/corporate", "/subcontracting"].map((source) => ({ source, destination: "/feed", permanent: false })),
    ];
  },
};

export default nextConfig;
