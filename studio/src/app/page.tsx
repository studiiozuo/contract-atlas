import Link from "next/link";
import { computeMetrics, recommendations } from "@/lib/metrics";
import { getSettings, recentActivity, spend } from "@/lib/services";
import { db } from "@/lib/db";
import { demoScope, keepDemo, type SP } from "@/lib/view";
import { integrationStatus } from "@/lib/status";
import type { Company, FollowUp, OutreachMessage, Proposal } from "@/lib/types";
import { Card, Empty, fmtTime, Notice, PageHeader, ScoreBadge, Stat, StageBadge, usd, DemoTag } from "@/components/ui";
import { Bars, Meter, TrendChart } from "@/components/charts";
import { ActionButton } from "@/components/client";
import { DemoScope } from "@/components/demo-scope";

export default async function CommandCenter({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scope = await demoScope(sp);
  const [m, settings, act, monthSpend, status, companies, outreach, proposals, followUps] = await Promise.all([
    computeMetrics({ includeDemo: scope.include }), getSettings(), recentActivity(14), spend(), integrationStatus(),
    db.list<Company>("companies"), db.list<OutreachMessage>("outreach_messages"), db.list<Proposal>("proposals"), db.list<FollowUp>("follow_ups"),
  ]);
  const recs = recommendations(m);
  const top = keepDemo(companies, scope.include).filter((c) => c.score !== undefined).sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 8);
  const awaitingOutreach = keepDemo(outreach, scope.include).filter((o) => o.status === "draft").length;
  const awaitingProposals = keepDemo(proposals, scope.include).filter((p) => p.status === "draft").length;
  const now = new Date().toISOString();
  const dueFollowUps = keepDemo(followUps, scope.include).filter((f) => f.status === "scheduled" && f.dueAt <= now).length;
  const missingRequired = status.rows.filter((r) => !r.configured && r.required !== "optional");
  const pct = (n: number) => `${n}%`;

  return (
    <>
      <PageHeader
        title="Executive Command Center"
        sub="Every figure on this page is computed from stored records. Estimates are labelled; targets are goals, not guarantees."
        actions={
          <>
            <ActionButton url="/api/workflow" data={{ op: "run" }} tone="primary" confirm="Run the daily workflow now? Paid API calls stay within your budget limits.">Run daily workflow</ActionButton>
            <Link href="/radar" className="inline-flex items-center rounded-lg border border-line bg-white px-3 py-1.5 text-[13px] font-medium hover:bg-slate-50">New search campaign</Link>
          </>
        }
      />
      <DemoScope scope={scope} />
      {missingRequired.length > 0 && (
        <Notice tone="amber">
          <b>Setup incomplete:</b> {missingRequired.map((r) => r.name).join(", ")} not configured. Features that need them are disabled and agents show “Offline”. <Link href="/settings#integrations" className="font-medium underline">See required credentials →</Link>
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Total leads" value={m.totalLeads} sub={`${m.newToday} discovered today`} href="/companies" />
        <Stat label="Qualified (70+)" value={m.qualified} sub={`target ${settings.dailyTargets.qualified}/day`} href="/scoring" />
        <Stat label="Elite / high priority" value={`${m.elite} / ${m.highPriority}`} sub="95+ / 80+ scores" href="/scoring" />
        <Stat label="Verified contacts" value={m.verifiedContacts} sub="from company-published pages" href="/contacts" />
        <Stat label="Buying signals" value={m.activeSignals} sub={`${m.confirmedSignals} confirmed`} href="/intent" />
        <Stat label="Proposals" value={m.proposalsGenerated} sub={`${awaitingProposals} awaiting review`} href="/proposals" />
        <Stat label="Outreach sent" value={m.outreachSent} sub={`${awaitingOutreach} awaiting approval`} href="/outreach" />
        <Stat label="Responses" value={m.responses} sub={`${pct(m.conversion.contactedToResponded)} response rate`} href="/pipeline" />
        <Stat label="Meetings" value={m.meetings} href="/pipeline" />
        <Stat label="Contracts signed" value={m.contractsSigned} sub={`avg ${usd(m.avgContractValue)}`} href="/revenue" />
        <Stat label="Revenue collected" value={usd(m.revenueCollected)} sub={`MRR ${usd(m.mrr)}`} tone={m.revenueCollected > 0 ? "pos" : undefined} href="/revenue" />
        <Stat label="Pipeline value (est.)" value={usd(m.pipelineValue)} sub={`weighted ${usd(m.weightedPipeline)} · estimate`} href="/pipeline" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Lead discovery — last 30 days" className="xl:col-span-2">
          <TrendChart data={m.discoveryByDay} xKey="day" series={[{ key: "discovered", label: "Discovered" }, { key: "qualified", label: "Qualified (70+)" }]} />
        </Card>
        <Card title="Spend & budget" href="/agents">
          <div className="space-y-3 text-[13px]">
            <div>
              <div className="mb-1 flex justify-between"><span>API spend this month</span><b className="num">{usd(monthSpend, 2)} / {usd(settings.monthlyBudgetUsd)}</b></div>
              <Meter value={monthSpend} max={settings.monthlyBudgetUsd} />
            </div>
            <Row k="Operating expenses (month)" v={usd(m.operatingExpensesMonth)} />
            <Row k="Production cost (all)" v={usd(m.productionCost)} />
            <Row k="Gross profit" v={usd(m.grossProfit)} />
            <Row k="Cost per qualified lead" v={m.qualified ? usd(m.costPerQualified, 2) : "—"} />
            <Row k="Client acquisition cost" v={m.contractsSigned ? usd(m.clientAcquisitionCost, 2) : "—"} />
            <p className="text-[11.5px] text-muted">Paid agents pause automatically when the monthly budget or daily paid-call limit ({settings.dailyPaidCallLimit}) is reached.</p>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Conversion funnel">
          <Bars data={m.funnel} xKey="stage" yKey="count" label="Companies" horizontal height={240} />
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px] text-muted">
            <span>Discovered → qualified <b className="num text-ink">{pct(m.conversion.discoveredToQualified)}</b></span>
            <span>Qualified → contacted <b className="num text-ink">{pct(m.conversion.qualifiedToContacted)}</b></span>
            <span>Contacted → responded <b className="num text-ink">{pct(m.conversion.contactedToResponded)}</b></span>
            <span>Responded → meeting <b className="num text-ink">{pct(m.conversion.respondedToMeeting)}</b></span>
            <span>Meeting → contract <b className="num text-ink">{pct(m.conversion.meetingToContract)}</b></span>
            <span>Overall <b className="num text-ink">{pct(m.conversion.overall)}</b></span>
          </div>
        </Card>
        <Card title="Revenue by month (collected)" href="/revenue">
          <Bars data={m.revenueByMonth.map((r) => ({ ...r, month: new Date(`${r.month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }) }))} xKey="month" yKey="revenue" label="Revenue" currency height={240} />
        </Card>
        <Card title="Leads by industry">
          {m.byIndustry.length ? <Bars data={m.byIndustry.slice(0, 8)} xKey="industry" yKey="leads" label="Leads" horizontal height={240} /> : <Empty>No leads yet.</Empty>}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Top prospects" href="/scoring" dense className="xl:col-span-2">
          {top.length ? (
            <ul className="divide-y divide-line">
              {top.map((c) => (
                <li key={c.id}>
                  <Link href={`/companies/${c.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-slate-50">
                    <span className="min-w-0 flex-1 truncate font-medium">{c.name} <DemoTag demo={c.demo} /></span>
                    <span className="text-[12px] text-muted">{c.industry}</span>
                    <StageBadge stage={c.stage} />
                    <ScoreBadge score={c.score} tier={c.tier} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4"><Empty>No scored leads yet. Run a search campaign from the Lead Radar, or load demo data in Settings.</Empty></div>
          )}
        </Card>
        <Card title="Needs your attention">
          <ul className="space-y-2 text-[13px]">
            <Todo href="/outreach" n={awaitingOutreach} label="outreach drafts awaiting approval" />
            <Todo href="/proposals" n={awaitingProposals} label="proposals awaiting review" />
            <Todo href="/pipeline" n={dueFollowUps} label="follow-ups due" />
            <Todo href="/settings#workflow" n={settings.workflowApproved ? 0 : 1} label="recurring workflow not yet approved (runs only on demand)" />
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Recommendations (from your data)">
          <ul className="list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed">
            {recs.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        </Card>
        <Card title="Live agent activity" href="/agents" dense>
          {act.length ? (
            <ul className="divide-y divide-line text-[12.5px]">
              {act.map((a) => (
                <li key={a.id} className="flex gap-3 px-4 py-2">
                  <span className="num w-24 shrink-0 text-muted">{fmtTime(a.at)}</span>
                  <span className="min-w-0 flex-1">{a.companyId ? <Link href={`/companies/${a.companyId}`} className="hover:underline">{a.message}</Link> : a.message}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4"><Empty>No activity yet.</Empty></div>
          )}
        </Card>
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between border-t border-line pt-2">
      <span className="text-muted">{k}</span>
      <b className="num">{v}</b>
    </div>
  );
}
function Todo({ href, n, label }: { href: string; n: number; label: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-2 hover:underline">
        <span className={`num grid h-6 min-w-6 place-items-center rounded-md px-1.5 text-[12px] font-semibold ${n ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}`}>{n}</span>
        {label}
      </Link>
    </li>
  );
}
