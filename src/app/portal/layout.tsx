import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "@fontsource-variable/inter";

export const metadata: Metadata = {
  title: "PixelSpun — Customer portal",
  description: "Track your PixelSpun order.",
  robots: { index: false, follow: false },
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return <main className="pw pw-grid-bg min-h-screen">{children}</main>;
}
