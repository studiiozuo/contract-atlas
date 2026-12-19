import type { Metadata, Viewport } from "next";
import "@fontsource-variable/geist";
import "@fontsource-variable/inter";
import { WorkforceShell } from "@/components/pw/shell";

export const metadata: Metadata = {
  title: "PixelSpun OS — Workforce",
  description: "Supervised agentic workforce operating system for PixelSpun.com",
};
export const viewport: Viewport = { themeColor: "#0b0d10", viewportFit: "cover" };

export default function WorkforceLayout({ children }: { children: React.ReactNode }) {
  return <WorkforceShell>{children}</WorkforceShell>;
}
