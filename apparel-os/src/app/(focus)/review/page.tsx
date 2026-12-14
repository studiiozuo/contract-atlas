import type { Metadata } from "next";
import { SwipeReview } from "@/components/design/swipe";

export const metadata: Metadata = { title: "Review designs" };

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return <SwipeReview token={t} />;
}
