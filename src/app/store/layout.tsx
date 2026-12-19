import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "@fontsource-variable/inter";

export const metadata: Metadata = {
  title: "PixelSpun — Digital Labor. Real Results.",
  description: "AI-assisted digital services, reviewed by a human before delivery.",
};

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <main className="pw pw-grid-bg min-h-screen">{children}</main>;
}
