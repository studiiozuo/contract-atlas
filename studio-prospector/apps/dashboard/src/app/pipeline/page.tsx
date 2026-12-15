import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { getPipeline } from "@/lib/data";
import { Board } from "./board";

export const metadata: Metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  const cards = await getPipeline();
  return (
    <>
      <PageHeader
        title="Pipeline"
        description="Drag a card to change its status, or focus a card and use the arrow keys after pressing space."
      />
      <Board cards={cards} />
    </>
  );
}
