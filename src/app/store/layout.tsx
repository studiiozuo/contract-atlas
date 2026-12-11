import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/inter";

export const metadata: Metadata = {
  title: "PixelSpun — Digital Labor. Real Results.",
  description: "AI-assisted digital services, reviewed by a human before delivery.",
};

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <div className="pw pw-grid-bg min-h-screen">{children}</div>;
}
