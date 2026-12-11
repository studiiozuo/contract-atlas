import { distributionView } from "@/lib/views/distribution";
import { plain, requireSession } from "@/lib/page";
import { getSettings } from "@/lib/org";
import { Distribution } from "@/components/distribution/distribution";

export const metadata = { title: "Distribution" };

export default async function Page() {
  const s = await requireSession();
  const [view, settings] = await Promise.all([distributionView(s.orgId), getSettings(s.orgId)]);
  return <Distribution view={plain(view)} emergency={settings.emergency_stop} canWrite={s.role !== "viewer"} />;
}
