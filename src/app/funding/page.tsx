import type { Metadata, Viewport } from "next";
import { FundingApp } from "@/components/funding/funding-app";
import { fundingState } from "@/lib/funding/state";
import { heartbeat } from "@/lib/funding/heartbeat";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bathtub CEOs — Funding Command Center", appleWebApp: { capable: true, title: "Funding", statusBarStyle: "black-translucent" } };
export const viewport: Viewport = { themeColor: "#0d0f12", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default async function FundingPage() {
  heartbeat();
  return <FundingApp initial={await fundingState()} />;
}
