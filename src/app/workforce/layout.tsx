import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/inter";
import { WorkforceShell } from "@/components/pw/shell";

export const metadata: Metadata = {
  title: "PixelSpun Workforce — Digital Labor. Real Results.",
  description: "Supervised agentic workforce operating system for PixelSpun.com",
};

export default function WorkforceLayout({ children }: { children: React.ReactNode }) {
  return <WorkforceShell>{children}</WorkforceShell>;
}
