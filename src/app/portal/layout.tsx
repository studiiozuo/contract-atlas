import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/inter";

export const metadata: Metadata = {
  title: "PixelSpun — Customer portal",
  description: "Track your PixelSpun order.",
  robots: { index: false, follow: false },
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return <div className="pw pw-grid-bg min-h-screen">{children}</div>;
}
