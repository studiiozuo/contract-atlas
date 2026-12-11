import { plain, requireSession } from "@/lib/page";
import { analytics } from "@/lib/views/analytics";
import { AnalyticsView } from "@/components/analytics/analytics-view";

export const metadata = { title: "Analytics" };

export default async function Page() {
  const s = await requireSession();
  return <AnalyticsView data={plain(await analytics(s.orgId))} />;
}
