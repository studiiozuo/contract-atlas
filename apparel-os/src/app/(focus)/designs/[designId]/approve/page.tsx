import type { Metadata } from "next";
import { DesignWorkspace } from "@/components/design/workspace";

export const metadata: Metadata = { title: "Approve design" };

// Opening this page never approves anything: the decision requires pressing Approve and confirming.
export default async function ApprovePage({ params, searchParams }: { params: Promise<{ designId: string }>; searchParams: Promise<{ t?: string }> }) {
  const { designId } = await params;
  const { t } = await searchParams;
  return <DesignWorkspace id={designId} token={t} mode="approve" />;
}
