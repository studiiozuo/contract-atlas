import { db } from "@/lib/db/store";
import { commandCenter, revenueSeries } from "@/lib/metrics";
import { plain, requireSession } from "@/lib/page";
import { CommandCenter } from "@/components/hq/command-center";

export const metadata = { title: "Command Center" };

export default async function Page() {
  const s = await requireSession();
  const [data, series, events] = await Promise.all([
    commandCenter(s.orgId),
    revenueSeries(s.orgId, "day", new Date(Date.now() - 30 * 86400000)),
    db().list("agent_events", s.orgId, {}, { orderBy: "created_at", desc: true, limit: 40 }),
  ]);
  return <CommandCenter initial={plain(data)} initialSeries={series} initialEvents={plain(events)} role={s.role} />;
}
