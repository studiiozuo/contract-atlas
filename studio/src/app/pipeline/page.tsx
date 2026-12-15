import Link from "next/link";
import { db } from "@/lib/db";
import { computeMetrics } from "@/lib/metrics";
import { demoScope, keepDemo, type SP } from "@/lib/view";
import { PIPELINE_STAGES, STAGE_LABEL, STAGE_PROBABILITY, type Company, type FollowUp } from "@/lib/types";
import { Badge, Card, DemoTag, Empty, fmtDate, PageHeader, ScoreBadge, Stat, usd } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { StageMover } from "@/components/stage-mover";
import { Bars } from "@/components/charts";
import { DemoScope } from "@/components/demo-scope";

export default async function PipelinePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const [companies, followUps, m] = await Promise.all([db.list<Company>("companies"), db.list<FollowUp>("follow_ups"), computeMetrics({ includeDemo: scope.include })]);
  const cos = keepDemo(companies, scope.include);
  const byId = new Map(companies.map((c) => [c.id, c]));
  const now = new Date().toISOString();
  const fus = keepDemo(followUps, scope.include).filter((f) => f.status === "scheduled").sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const due = fus.filter((f) => f.dueAt <= now);
  const active = PIPELINE_STAGES.filter((s) => s !== "new" && s !== "researching");
  return (
    <>
      <PageHeader title="CRM Sales Pipeline" sub="Fifteen stages from discovery to renewal. Moving a company to Responded, Meeting booked or Closed lost cancels scheduled outreach and follow-ups automatically." actions={<ActionButton url="/api/agents/crm" data={{ op: "start", wait: true }}>Run CRM maintenance</ActionButton>} />
      <DemoScope scope={scope} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Open pipeline (est.)" value={usd(m.pipelineValue)} sub="estimates" />
        <Stat label="Weighted forecast (est.)" value={usd(m.weightedPipeline)} sub="by stage probability" />
        <Stat label="Follow-ups due" value={due.length} tone={due.length ? "warn" : undefined} />
        <Stat label="Won (contracts)" value={m.contractsSigned} tone="pos" />
      </div>

      <Card title={`Follow-ups (${fus.length} scheduled)`} className="mb-4" dense>
        {fus.length ? (
          <ul className="divide-y divide-line text-[13px]">
            {fus.slice(0, 25).map((f) => {
              const c = byId.get(f.companyId);
              const overdue = f.dueAt <= now;
              return (
                <li key={f.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
                  <span className={`num w-24 text-[12px] ${overdue ? "font-semibold text-amber-700" : "text-muted"}`}>{fmtDate(f.dueAt)}</span>
                  <span className="min-w-0 flex-1">{c ? <Link href={`/companies/${c.id}`} className="font-medium hover:text-blue-700">{c.name}</Link> : "—"} <DemoTag demo={f.demo} /> — {f.note} {f.auto && <Badge>auto</Badge>}</span>
                  <ActionButton url={`/api/records/follow_ups/${f.id}`} method="PATCH" data={{ status: "done" }} className="!px-2 !py-0.5 !text-[12px]">Done</ActionButton>
                  <ActionButton url={`/api/records/follow_ups/${f.id}`} method="PATCH" data={{ status: "cancelled" }} tone="danger" className="!px-2 !py-0.5 !text-[12px]">Cancel</ActionButton>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-4"><Empty>No follow-ups scheduled.</Empty></div>
        )}
      </Card>

      <Card title="Weighted value by stage (estimate)" className="mb-4">
        <Bars data={m.pipelineByStage.filter((p) => p.count).map((p) => ({ stage: STAGE_LABEL[p.stage], weighted: p.weighted }))} xKey="stage" yKey="weighted" label="Weighted value" currency horizontal height={Math.max(160, m.pipelineByStage.filter((p) => p.count).length * 30)} />
      </Card>

      <div className="-mx-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0">
        <div className="flex gap-3" style={{ minWidth: active.length * 250 }}>
          {active.map((stage) => {
            const xs = cos.filter((c) => c.stage === stage).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
            const value = xs.reduce((s, c) => s + (c.estimatedValueUsd ?? 0), 0);
            return (
              <div key={stage} className="w-[240px] shrink-0 rounded-xl border border-line bg-slate-50/70">
                <div className="border-b border-line px-3 py-2">
                  <div className="flex items-center justify-between text-[13px] font-semibold"><span>{STAGE_LABEL[stage]}</span><span className="num text-muted">{xs.length}</span></div>
                  <div className="num text-[11.5px] text-muted">{usd(value)} est. · {Math.round(STAGE_PROBABILITY[stage] * 100)}% prob.</div>
                </div>
                <div className="max-h-[520px] space-y-2 overflow-y-auto p-2">
                  {xs.slice(0, 40).map((c) => (
                    <div key={c.id} className="rounded-lg border border-line bg-white p-2 text-[12.5px]">
                      <Link href={`/companies/${c.id}`} className="font-medium hover:text-blue-700">{c.name}</Link> <DemoTag demo={c.demo} />
                      <div className="mt-1 flex items-center justify-between gap-1"><ScoreBadge score={c.score} tier={c.tier} /><span className="num text-muted">{c.estimatedValueUsd ? usd(c.estimatedValueUsd) : ""}</span></div>
                      {c.nextAction && <div className="mt-1 text-[11.5px] text-muted">{c.nextAction}</div>}
                      <div className="mt-1.5"><StageMover id={c.id} current={c.stage} /></div>
                    </div>
                  ))}
                  {!xs.length && <div className="px-1 py-3 text-center text-[12px] text-muted">Empty</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-[12px] text-muted">{cos.filter((c) => c.stage === "new" || c.stage === "researching").length} companies in “Newly discovered” / “Researching” are listed in <Link href="/companies" className="underline">Company Intelligence</Link>.</p>
    </>
  );
}
