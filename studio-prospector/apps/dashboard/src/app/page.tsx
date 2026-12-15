import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { COMPANY_STATUSES } from "@sp/db";
import { FunnelChart, LeadsOverTime } from "@/components/charts";
import { PageHeader, Panel } from "@/components/page-header";
import { RunPipelineButton } from "@/components/run-pipeline";
import { getOverview, runDialogProps, runState } from "@/lib/data";
import { fmtAgo, fmtInt, fmtPct, fmtUsd } from "@/lib/format";
import { COMPANY_LOOK, RunStatusBadge, StatusPill } from "@/lib/status";

export default async function OverviewPage() {
  const [o, run] = await Promise.all([getOverview(), runDialogProps()]);

  const tiles = [
    { label: "Leads", value: fmtInt(o.total), note: `${o.counts.new} not yet researched`, href: "/leads" },
    { label: "Qualified, not contacted", value: fmtInt(o.counts.qualified), note: "Ready for outreach", href: "/pipeline" },
    { label: "Awaiting approval", value: fmtInt(o.drafts), note: `${o.approved} approved, queued`, href: "/approvals", signal: o.drafts > 0 },
    { label: "Sent, last 7 days", value: fmtInt(o.sent7d), note: "Including follow-ups" },
    { label: "Reply rate", value: fmtPct(o.replyRate), note: `${o.replied} of ${o.contacted} contacted` },
    { label: "Agent spend, 30 days", value: fmtUsd(o.spend30d), note: "Claude usage", href: "/runs" },
  ];

  return (
    <>
      <PageHeader
        title="Overview"
        description={
          o.lastRun ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              Last pipeline run {fmtAgo(o.lastRun.startedAt)} <RunStatusBadge status={runState(o.lastRun)} />
            </span>
          ) : "No pipeline runs yet."
        }
        actions={<RunPipelineButton {...run} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => {
          const body = (
            <>
              <div className="text-xs text-muted-foreground">{t.label}</div>
              <div className="tabular mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight">
                {t.signal && <span aria-hidden className="size-2 rounded-full bg-signal" />}
                {t.value}
              </div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">{t.note}</div>
            </>
          );
          const cls = "block rounded-lg border bg-card p-4";
          return t.href ? (
            <Link key={t.label} href={t.href} className={`${cls} transition-colors hover:border-foreground/30`}>{body}</Link>
          ) : (
            <div key={t.label} className={cls}>{body}</div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Funnel" description="Leads that reached each stage, all time">
          <FunnelChart data={o.funnel} />
        </Panel>
        <Panel title="Leads over time" description="New leads found per week, last 12 weeks">
          <LeadsOverTime data={o.weeks} />
        </Panel>
      </div>

      <Panel
        className="mt-4"
        title="By status"
        actions={<Link href="/pipeline" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">Pipeline <ArrowRight className="size-3" /></Link>}
      >
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {COMPANY_STATUSES.map((s) => (
            <li key={s}>
              <Link href={`/leads?status=${s}`} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 hover:border-foreground/30">
                <StatusPill look={COMPANY_LOOK[s]} />
                <span className="tabular text-sm font-semibold">{o.counts[s]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
