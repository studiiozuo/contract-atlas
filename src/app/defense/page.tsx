import { RadarPage } from "@/components/radar-page";
export const dynamic = "force-dynamic";
export default function Page() {
  return <RadarPage title="Defense Contracts" sub="Public, non-sensitive DoD procurement. Classified, weapons and export-controlled notices are flagged restricted and excluded from AI processing." buyerType="defense" />;
}
