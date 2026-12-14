import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import { EventsProvider } from "@/lib/events";
import "./globals.css";

export const metadata: Metadata = {
  title: "Public Domain IP Radar",
  description: "Discover, research and develop public-domain stories into animated franchises.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <EventsProvider>
          <Shell>{children}</Shell>
        </EventsProvider>
      </body>
    </html>
  );
}
