import Link from "next/link";
import { prettyAgency } from "@/lib/feed-view";
import { db } from "@/lib/db";
import { listScored, integrationStatus, getActiveProfile } from "@/lib/services";
import { toRow } from "@/lib/rows";
import type { ActiveContract, AgentRun, Approval, Finding } from "@/lib/types";
import { PIPELINE_STAGES } from "@/lib/types";
import { agentById } from "@/lib/agents/registry";
import { Badge, Card, ClassBadge, Empty, SampleBanner, Stat, TierBadge } from "@/components/ui";
import { HBar, ProfitVsCapital, VBar } from "@/components/charts";
import { ago, date, daysUntil, money, pct } from "@/lib/format";
import { FirstRun } from "@/components/first-run";

export const dynamic = "force-dynamic";

const ACTIVE_BID = ["Proposal preparation", "Ready for submission", "Submitted", "Evaluation", "Negotiation"];

export default async function CommandCenter({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const range = Number((await searchParams).range ?? 30);
  const [scored, contracts, runs, findings, approvals, profile, snapshot] = await Promise.all([
    listScored(),
    db.list<ActiveContract>("contracts"),
    db.list<AgentRun>("agent_runs"),
    db.list<Finding>("findings"),
    db.list<Approval>("approvals"),
    getActiveProfile(),
    db.get<{ id: string; overTime: { fiscalYear: string; amount: number }[]; forecast: { fiscalYear: string; amount: number } | null }>("settings", "market-snapshot"),
  ]);
  const integ = integrationStatus();
  const rows = scored.map(toRow);
  const hasSample = rows.some((r) => r.isSample);
  const real = rows.filter((r) => !r.isSample);
  const verifiedOpen = real.filter((r) => r.verificationClass === "verified_open" && r.status === "open");
  const sinceMs = Date.now() - range * 86_400_000;
  const newly = verifiedOpen.filter((r) => new Date(r.discoveredAt).getTime() > sinceMs);
  const actionable = verifiedOpen.filter((r) => r.actionable);
  const highPriority = actionable.filter((r) => r.tier === "S" || r.tier === "A");
  const published = verifiedOpen.reduce((a, r) => a + (r.publishedValue ?? 0), 0);
  const attainable = actionable.reduce((a, r) => a + r.revenue, 0);
  const potentialProfit = actionable.reduce((a, r) => a + Math.max(0, r.profit ?? 0), 0);
  const requiredWC = actionable.reduce((a, r) => a + r.peakWC, 0);
  const activeBids = rows.filter((r) => r.pipelineStage && ACTIVE_BID.includes(r.pipelineStage)).length;
  const upcoming = verifiedOpen.filter((r) => {
    const d = daysUntil(r.deadline);
    return d !== null && d >= 0 && d <= 14;
  });
  const realContracts = contracts.filter((c) => !c.isSample);
  const collected = realContracts.flatMap((c) => c.invoices).reduce((a, i) => a + (i.paidAt ? i.paidAmount ?? i.amount : 0), 0);
  const realized = realContracts.reduce((a, c) => a + c.invoices.reduce((x, i) => x + (i.paidAt ? i.paidAmount ?? i.amount : 0), 0) - c.costsIncurred, 0);

  const top = rows.filter((r) => r.verificationClass === "verified_open" && r.status === "open").slice(0, 10);
  const byType = ["federal", "defense", "state", "municipal", "corporate", "international"].map((t) => ({ name: t[0].toUpperCase() + t.slice(1), value: rows.filter((r) => r.buyerType === t && r.status !== "closed").length })).filter((d) => d.value > 0);
  const funnel = PIPELINE_STAGES.map((s) => ({ name: s, value: rows.filter((r) => r.pipelineStage === s).length })).filter((d) => d.value > 0);
  const recentRuns = [...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 8);
  const latestFindings = [...findings].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
  const pending = approvals.filter((a) => a.status === "pending");
  const deadlines = rows
    .filter((r) => r.status === "open" && r.deadline && (daysUntil(r.deadline) ?? -1) >= 0)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))
    .slice(0, 8);
  const actions = [
    ...pending.slice(0, 3).map((a) => ({ href: "/agents#approvals", text: `Approve or reject: ${a.title}`, tone: "accent" as const })),
    ...highPriority.slice(0, 4).map((r) => ({ href: `/opportunities/${r.id}`, text: `${r.title}: ${r.recommendation}`, tone: "pos" as const })),
    ...upcoming.filter((r) => !r.pipelineStage || r.pipelineStage === "Discovered").slice(0, 3).map((r) => ({ href: `/opportunities/${r.id}`, text: `Deadline in ${daysUntil(r.deadline)}d and not screened: ${r.title}`, tone: "warn" as const })),
  ];
  if (!profile.naicsCodes.length) actions.unshift({ href: "/settings", text: "Complete the company profile (NAICS codes, cash, credentials) so scoring reflects your business.", tone: "warn" as const });

  const empty = rows.length === 0;
  return (
    <div className="space-y-3">
      <SampleBanner show={hasSample} />
      {empty && <FirstRun integrations={integ} />}

      {/* Market / system status */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="text-muted">Status:</span>
        <Badge tone={integ.samGov ? "pos" : "warn"}>SAM.gov {integ.samGov ? "connected" : "no key"}</Badge>
        <Badge tone={integ.usaspending ? "pos" : "warn"}>USAspending {integ.usaspending ? "on" : "off"}</Badge>
        <Badge tone={integ.anthropic ? "pos" : "warn"}>Claude {integ.anthropic ? "connected" : "no key"}</Badge>
        <Badge tone={integ.database === "supabase" ? "pos" : "neutral"}>DB: {integ.database}</Badge>
        <Badge tone={integ.cronSecret ? "pos" : "neutral"}>Scheduler {integ.cronSecret ? "armed" : "manual"}</Badge>
        <span className="ml-auto text-muted">Window: last {range} days</span>
      </div>

      {/* KPI cards: potential (estimates) separated from booked (actuals) */}
      <div className="grid gap-2 lg:grid-cols-[3fr_1fr]">
        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Pipeline potential — estimates</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            <Stat label="Verified open" value={verifiedOpen.length} sub={`${newly.length} new in ${range}d`} />
            <Stat label="High priority" value={highPriority.length} tone="accent" sub="S/A tier, no blocking gates" />
            <Stat label="Published value" value={money(published, true)} sub="ceilings & estimates as published" title="Sum of published values on verified open notices. Not revenue." />
            <Stat label="Attainable revenue" value={money(attainable, true)} sub="actionable, modelled" />
            <Stat label="Potential profit" value={money(potentialProfit, true)} tone="pos" sub="contribution, unweighted" />
            <Stat label="Required capital" value={money(requiredWC, true)} tone={requiredWC > profile.availableCash ? "warn" : undefined} sub={`vs ${money(profile.availableCash, true)} cash`} />
            <Stat label="Active bids" value={activeBids} />
            <Stat label="Deadlines ≤14d" value={upcoming.length} tone={upcoming.length ? "warn" : undefined} />
            <Stat label="New discoveries" value={newly.length} sub={`last ${range} days`} />
            <Stat label="Pending approvals" value={pending.length} tone={pending.length ? "accent" : undefined} />
          </div>
        </div>
        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wider text-muted">Booked — actuals</div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1 xl:grid-cols-2">
            <Stat label="Awarded contracts" value={realContracts.length} />
            <Stat label="Collected revenue" value={money(collected, true)} tone="pos" sub="payments received" />
            <Stat label="Realized profit" value={money(realized, true)} tone={realized >= 0 ? "pos" : "neg"} sub="collected − costs incurred" />
          </div>
        </div>
      </div>

      {/* Middle */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Card title="Top-ranked verified opportunities" href="/radar" className="xl:col-span-2" dense>
          {top.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-left text-[10.5px] uppercase tracking-wide text-muted">
                  <tr className="border-b border-line">
                    <th className="px-3 py-1.5">Score</th>
                    <th className="px-2">Opportunity</th>
                    <th className="px-2">Conf.</th>
                    <th className="px-2 text-right">Est. profit</th>
                    <th className="px-2 text-right">Peak capital</th>
                    <th className="px-2">Deadline</th>
                    <th className="px-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((r) => (
                    <tr key={r.id} className="border-b border-line/60 hover:bg-panel-2">
                      <td className="px-3 py-1.5"><TierBadge tier={r.tier} score={r.score} /></td>
                      <td className="max-w-[320px] px-2">
                        <Link href={`/opportunities/${r.id}`} className="line-clamp-1 font-medium hover:text-accent">{r.title}</Link>
                        <div className="line-clamp-1 text-[11px] text-muted">{prettyAgency(r.buyer)}</div>
                      </td>
                      <td className="px-2"><Badge tone={r.confidenceLabel === "High" ? "pos" : r.confidenceLabel === "Medium" ? "warn" : "neutral"}>{r.confidenceLabel}</Badge></td>
                      <td className={`num px-2 text-right ${r.profit === null ? "text-muted" : r.profit >= 0 ? "text-pos" : "text-neg"}`}>{money(r.profit, true)}</td>
                      <td className="num px-2 text-right">{money(r.peakWC, true)}</td>
                      <td className="whitespace-nowrap px-2">{date(r.deadline)}</td>
                      <td className="max-w-[200px] px-2 text-[11px] text-muted"><span className="line-clamp-2">{r.recommendation}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-3"><Empty>No verified open opportunities yet. Run the Federal Scout from the Agent Center.</Empty></div>
          )}
        </Card>
        <div className="space-y-3">
          <Card title="Opportunity distribution (not closed)">
            {byType.length ? <HBar data={byType} height={Math.max(120, byType.length * 30)} /> : <Empty>No data</Empty>}
          </Card>
          <Card title="Upcoming deadlines" href="/pipeline">
            {deadlines.length ? (
              <ol className="relative space-y-2 border-l border-line pl-3">
                {deadlines.map((r) => {
                  const d = daysUntil(r.deadline)!;
                  return (
                    <li key={r.id} className="relative">
                      <span className={`absolute -left-[17px] top-1 h-2 w-2 rounded-full ${d <= 3 ? "bg-neg" : d <= 10 ? "bg-warn" : "bg-pos"}`} />
                      <Link href={`/opportunities/${r.id}`} className="line-clamp-1 text-xs hover:text-accent">{r.title}</Link>
                      <div className="text-[10.5px] text-muted">{date(r.deadline)} · {d}d · {r.pipelineStage ?? "not in pipeline"}</div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <Empty>No open deadlines</Empty>
            )}
          </Card>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Card title="Agent activity monitor" href="/agents" className="xl:col-span-1">
          {recentRuns.length ? (
            <ul className="space-y-1.5">
              {recentRuns.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="line-clamp-1">
                    <span className="font-medium">{agentById(r.agentId)?.name}</span> <span className="text-muted">· {r.task}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Badge tone={r.status === "succeeded" ? "pos" : r.status === "failed" ? "neg" : r.status === "running" ? "accent" : "warn"}>{r.status.replace("_", " ")}</Badge>
                    <span className="text-[10px] text-muted">{ago(r.startedAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No agent runs yet. Agents only show activity when they actually run.</Empty>
          )}
        </Card>
        <Card title="Profit vs working capital" href="/financial" className="xl:col-span-2">
          {rows.length ? (
            <ProfitVsCapital cashLine={profile.availableCash} points={rows.filter((r) => r.revenue > 0 && r.profit !== null && r.status !== "closed").map((r) => ({ id: r.id, title: r.title, peakWC: Math.round(r.peakWC), profit: Math.round(r.profit!), score: r.score, actionable: r.actionable }))} />
          ) : (
            <Empty>No modelled opportunities</Empty>
          )}
        </Card>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Card title="Acquisition pipeline funnel" href="/pipeline">
          {funnel.length ? <HBar data={funnel} height={Math.max(120, funnel.length * 26)} /> : <Empty>Pipeline is empty</Empty>}
        </Card>
        <Card title="Contract spending trend (your NAICS)" href="/awards">
          {snapshot?.overTime?.length ? (
            <>
              <VBar forecastKey data={[...snapshot.overTime.map((r) => ({ name: `FY${r.fiscalYear.slice(-2)}`, value: r.amount })), ...(snapshot.forecast ? [{ name: `FY${snapshot.forecast.fiscalYear.slice(-2)}*`, value: snapshot.forecast.amount, forecast: true }] : [])]} />
              <div className="text-[10.5px] text-muted">USAspending.gov obligations. * dashed = simple trend prediction, not a contract. Current FY is partial.</div>
            </>
          ) : (
            <Empty>Run Market Forecasting to load USAspending trends.</Empty>
          )}
        </Card>
        <Card title="High-priority actions">
          {actions.length ? (
            <ul className="space-y-1.5">
              {actions.slice(0, 9).map((a, i) => (
                <li key={i} className="flex gap-2 text-xs">
                  <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${a.tone === "pos" ? "bg-pos" : a.tone === "warn" ? "bg-warn" : "bg-accent"}`} />
                  <Link href={a.href} className="line-clamp-2 hover:text-accent">{a.text}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Nothing needs attention</Empty>
          )}
        </Card>
      </div>

      <Card title="Latest intelligence findings" href="/agents">
        {latestFindings.length ? (
          <ul className="grid gap-x-6 gap-y-1.5 md:grid-cols-2">
            {latestFindings.map((f) => (
              <li key={f.id} className="text-xs">
                <div className="flex items-center gap-1.5">
                  <Badge tone={f.kind === "risk" ? "neg" : f.isPrediction ? "accent" : f.kind === "amendment" ? "warn" : "neutral"}>{f.isPrediction ? "prediction" : f.kind.replace("_", " ")}</Badge>
                  {f.opportunityId ? <Link href={`/opportunities/${f.opportunityId}`} className="line-clamp-1 font-medium hover:text-accent">{f.title}</Link> : <span className="line-clamp-1 font-medium">{f.title}</span>}
                </div>
                <div className="line-clamp-1 text-[11px] text-muted">{agentById(f.agentId)?.name} · {ago(f.at)} · {f.detail}</div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No findings yet</Empty>
        )}
      </Card>
      <p className="text-[10.5px] text-muted">
        Scores rank opportunities against your profile; they are not win probabilities. Potential values are estimates and never mixed with booked revenue. Capital efficiency (profit ÷ peak capital) of top item: {pct(top[0]?.capitalEfficiency ?? null)}. Classes: <ClassBadge value="verified_open" /> <ClassBadge value="prospect_lead" /> <ClassBadge value="supplier_registration" /> <ClassBadge value="predicted" />
      </p>
    </div>
  );
}
