import type { Metadata } from "next";
import { DesignWorkspace } from "@/components/design/workspace";

export const metadata: Metadata = { title: "Design preview" };

export default async function PreviewPage({ params, searchParams }: { params: Promise<{ designId: string }>; searchParams: Promise<{ t?: string }> }) {
  const { designId } = await params;
  const { t } = await searchParams;
  return <DesignWorkspace id={designId} token={t} mode="preview" />;
}
