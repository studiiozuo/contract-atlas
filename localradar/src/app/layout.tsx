import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "LOCALRADAR — Local Business Intelligence",
  description: "Discover, filter and analyze local businesses on a live map with coordinated AI agents.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#080D14",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
