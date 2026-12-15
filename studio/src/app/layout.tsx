import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Shell } from "@/components/shell";

// Every page reads live records; nothing is prerendered at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Studio Command Center — Lead Generation",
  description: "AI-powered client acquisition for an animation production studio",
  appleWebApp: { capable: true, title: "Studio CC", statusBarStyle: "default" },
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
