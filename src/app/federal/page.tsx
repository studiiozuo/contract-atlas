import { RadarPage } from "@/components/radar-page";
export const dynamic = "force-dynamic";
export default function Page() {
  return <RadarPage title="Federal Contracts" sub="Civilian agency solicitations from SAM.gov. USAspending data is used for history only, never as proof a solicitation is open." buyerType="federal" />;
}
