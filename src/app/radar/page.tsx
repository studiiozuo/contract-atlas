import { RadarPage } from "@/components/radar-page";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <RadarPage title="Opportunity Radar" sub="All discovered opportunities, scored against your active company profile." q={(await searchParams).q} />;
}
