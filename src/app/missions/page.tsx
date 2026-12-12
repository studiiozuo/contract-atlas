import Link from "next/link";
import { BEAUMONT } from "@/lib/missions/beaumont";
import { getMission } from "@/lib/missions/state";
import { Badge, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Missions · Contract Atlas" };

export default async function Missions() {
  const s = await getMission(BEAUMONT.id);
  const last = s.stages[s.stages.length - 1];
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Acquisition missions" sub="Contracts you are actively working to win: solicitation, suppliers, pricing, compliance and the bid, in one place." />
      <Link href={`/missions/${BEAUMONT.id}`} className="block rounded-lg border border-line bg-panel p-4 hover:border-accent">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] font-semibold uppercase tracking-wide text-accent">Live · Federal Bureau of Prisons</div>
            <div className="mt-1 text-[18px] font-semibold">{BEAUMONT.name}</div>
            <div className="text-[13.5px] text-muted">Solicitation {BEAUMONT.solicitation} · quotes due {BEAUMONT.deadlineText}</div>
          </div>
          <Badge tone="warn">Set-aside question open</Badge>
        </div>
        <div className="mt-3 text-[13.5px]">Current stage: <b>{last?.stage}</b> · {s.suppliers.length} suppliers discovered · {s.suppliers.filter((x) => x.quotes.length).length} with written quotes</div>
      </Link>
      <p className="mt-4 text-[13px] text-muted">New missions are created from a tracked opportunity. For now the Beaumont mission is the only one; the workflow will be generalized after it is proven.</p>
    </div>
  );
}
