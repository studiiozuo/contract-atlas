import { db } from "@/lib/db/store";
import { OFFICE_LEVELS, officeLevel } from "@/lib/engine/progression";
import { plain, requireSession } from "@/lib/page";
import { workforceView } from "@/lib/views/agents";
import { OfficePage } from "@/components/office/office-page";

export const metadata = { title: "Virtual Office" };

export default async function Page() {
  const s = await requireSession();
  const store = db();
  const [v, payouts, upgrades] = await Promise.all([workforceView(s.orgId), store.list("payouts", s.orgId), store.list("office_upgrades", s.orgId, {}, { orderBy: "level" })]);
  const lifetime = +payouts.reduce((a, p) => a + p.amount_usd, 0).toFixed(2);
  const lvl = officeLevel(lifetime);
  return (
    <OfficePage
      agents={plain(v.agents)}
      lifetime={lifetime}
      level={{ current: { ...lvl.current }, next: lvl.next ? { ...lvl.next } : null, progress: lvl.progress }}
      levels={OFFICE_LEVELS.map((l) => ({ ...l }))}
      upgrades={plain(upgrades)}
      orgId={s.orgId}
    />
  );
}
