import Link from "next/link";
import { prettyAgency } from "@/lib/feed-view";
import { db } from "@/lib/db";
import { listScored, integrationStatus, getActiveProfile } from "@/lib/services";
import { toRow } from "@/lib/rows";
import type { ActiveContract, AgentRun, Approval, Finding } from "@/lib/types";
import { PIPELINE_STAGES } from "@/lib/types";
import { agentById } from "@/lib/agents/registry";
import { Badge, Card, ClassBadge, Empty, PageHeader, SampleBanner, Stat, TierBadge, cn } from "@/components/ui";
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
  const byType = ["defense", "federal"].map((t) => ({ name: t === "defense" ? "Defense" : "Civilian federal", value: rows.filter((r) => r.buyerType === t && r.status !== "closed").length })).filter((d) => d.value > 0);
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
  const ok = [integ.samGov, integ.usaspending, integ.anthropic, integ.database === "supabase", integ.cronSecret];
  return (
    <div className="space-y-4">
      <PageHeader title="Command Center" sub="Your pipeline at a glance: what is open, what is due, and what needs a decision. Potential values are estimates and are kept apart from booked revenue." />
      <SampleBanner show={hasSample} />
      {empty && <FirstRun integrations={integ} />}

      {/* System status, one line like the Live Feed */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-line bg-panel px-3 py-2 text-[13px]">
        <span className={cn("h-2 w-2 shrink-0 rounded-full", ok.every(Boolean) ? "bg-pos" : "bg-warn")} />
        <span className="text-muted">
          SAM.gov <b className={integ.samGov ? "text-pos" : "text-warn"}>{integ.samGov ? "connected" : "no key"}</b> · USAspending <b className={integ.usaspending ? "text-pos" : "text-warn"}>{integ.usaspending ? "on" : "off"}</b> · Claude <b className={integ.anthropic ? "text-pos" : "text-warn"}>{integ.anthropic ? "connected" : "no key"}</b>
          <span className="hidden sm:inline"> · Database {integ.database} · Scheduler {integ.cronSecret ? "armed" : "manual"}</span>
        </span>
        <span className="ml-auto text-muted">Last {range} days</span>
      </div>

      {/* The four numbers that drive the day */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Link href="/feed" className="block"><Stat label="Verified open" value={verifiedOpen.length} sub={`${newly.length} new in ${range} days`} /></Link>
        <Link href="/pipeline" className="block"><Stat label="Due within 14 days" value={upcoming.length} tone={upcoming.length ? "warn" : undefined} sub="open deadlines" /></Link>
        <Link href="/radar" className="block"><Stat label="High priority" value={highPriority.length} tone="accent" sub="S/A tier, no blocking gates" /></Link>
        <Link href="/agents#approvals" className="block"><Stat label="Waiting for you" value={pending.length} tone={pending.length ? "accent" : undefined} sub="approvals pending" /></Link>
      </div>

      {/* Potential (estimates) and booked (actuals) are separate groups and never added together */}
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <section>
          <h2 className="mb-2 text-[15px] font-semibold">Pipeline potential <span className="text-[13px] font-normal text-muted">· estimates</span></h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <Stat label="Published value" value={money(published, true)} sub="ceilings & estimates as published" title="Sum of published values on verified open notices. Not revenue." />
            <Stat label="Attainable revenue" value={money(attainable, true)} sub="actionable, modelled" />
            <Stat label="Potential profit" value={money(potentialProfit, true)} tone="pos" sub="contribution, unweighted" />
            <Stat label="Capital needed" value={money(requiredWC, true)} tone={requiredWC > profile.availableCash ? "warn" : undefined} sub={`vs ${money(profile.availableCash, true)} cash`} />
            <Stat label="Active bids" value={activeBids} sub="proposal to negotiation" />
            <Stat label="New discoveries" value={newly.length} sub={`last ${range} days`} />
          </div>
        </section>
        <section>
          <h2 className="mb-2 text-[15px] font-semibold">Booked <span className="text-[13px] font-normal text-muted">· actuals</span></h2>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Awarded contracts" value={realContracts.length} />
            <Stat label="Collected revenue" value={money(collected, true)} tone="pos" sub="payments received" />
            <Stat label="Realized profit" value={money(realized, true)} tone={realized >= 0 ? "pos" : "neg"} sub="collected − costs incurred" />
          </div>
        </section>
      </div>

      {/* Top opportunities as cards, same style as the Live Feed */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold">Top-ranked open opportunities</h2>
            <Link href="/radar" className="text-[13px] text-accent hover:underline">See all in Radar →</Link>
          </div>
          {top.length ? (
            <ul className="space-y-2">
              {top.map((r) => {
                const d = daysUntil(r.deadline);
                const soon = d !== null && d >= 0 && d <= 7;
                return (
                  <li key={r.id} className="grid gap-3 rounded-lg border border-line bg-panel p-3.5 md:px-5">
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[12px]">
                          <TierBadge tier={r.tier} score={r.score} />
                          <Badge tone={r.confidenceLabel === "High" ? "pos" : r.confidenceLabel === "Medium" ? "warn" : "neutral"}>{r.confidenceLabel} confidence</Badge>
                        </span>
                        <span className="truncate text-[12px] font-semibold uppercase tracking-wide text-accent">{r.buyerType === "defense" ? "Defense" : "Civilian"}</span>
                      </div>
                      <Link href={`/opportunities/${r.id}`} className="mt-1.5 block text-[16px] font-semibold leading-snug hover:text-accent">{r.title}</Link>
                      <div className="mt-0.5 truncate text-[13.5px] text-muted">{prettyAgency(r.buyer)}</div>
                      <div className="mt-2 line-clamp-2 text-[13px] text-muted">{r.recommendation}</div>
                    </div>
                    <div className="grid grid-cols-3 overflow-hidden rounded-md border border-line md:max-w-lg">
                      <div className="min-w-0 px-3 py-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">Est. profit</div>
                        <div className={cn("text-[15px] font-semibold sm:text-[16px]", r.profit === null ? "text-muted" : r.profit >= 0 ? "text-pos" : "text-neg")}>{money(r.profit, true)}</div>
                      </div>
                      <div className="min-w-0 border-l border-line px-3 py-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">Peak capital</div>
                        <div className="text-[15px] font-semibold sm:text-[16px]">{money(r.peakWC, true)}</div>
                      </div>
                      <div className="min-w-0 border-l border-line px-3 py-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">Due</div>
                        <div className={cn("whitespace-nowrap text-[14px] font-semibold sm:text-[16px]", soon && "text-warn")}>{r.deadline ? date(r.deadline) : "—"}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5 text-[13.5px]">
                      {r.sourceUrl ? <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">View on SAM.gov ↗</a> : <span />}
                      <Link href={`/opportunities/${r.id}`} className="shrink-0 rounded-md border border-accent/50 px-3 py-1.5 text-[13px] text-accent hover:bg-accent/10">Open analysis →</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>No verified open opportunities yet. Track contracts from the Live Feed, or run the Federal Scout from the Agent Center.</Empty>
          )}
        </section>

        <div className="min-w-0 space-y-4">
          <Card title="Upcoming deadlines" href="/pipeline">
            {deadlines.length ? (
              <ol className="relative space-y-3 border-l border-line pl-4">
                {deadlines.map((r) => {
                  const d = daysUntil(r.deadline)!;
                  return (
                    <li key={r.id} className="relative">
                      <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ${d <= 3 ? "bg-neg" : d <= 10 ? "bg-warn" : "bg-pos"}`} />
                      <Link href={`/opportunities/${r.id}`} className="line-clamp-2 text-[14px] font-medium leading-snug hover:text-accent">{r.title}</Link>
                      <div className="text-[12.5px] text-muted">{date(r.deadline)} · {d === 0 ? "today" : `${d} day${d === 1 ? "" : "s"} left`} · {r.pipelineStage ?? "not in pipeline"}</div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <Empty>No open deadlines</Empty>
            )}
          </Card>
          <Card title="High-priority actions">
            {actions.length ? (
              <ul className="space-y-2.5">
                {actions.slice(0, 9).map((a, i) => (
                  <li key={i} className="flex gap-2.5 text-[14px] leading-snug">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.tone === "pos" ? "bg-pos" : a.tone === "warn" ? "bg-warn" : "bg-accent"}`} />
                    <Link href={a.href} className="line-clamp-2 hover:text-accent">{a.text}</Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nothing needs attention</Empty>
            )}
          </Card>
          <Card title="Open opportunities by buyer">
            {byType.length ? <HBar data={byType} height={Math.max(100, byType.length * 34)} /> : <Empty>No data</Empty>}
          </Card>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Agent activity monitor" href="/agents" className="xl:col-span-1">
          {recentRuns.length ? (
            <ul className="space-y-1.5">
              {recentRuns.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-[13.5px]">
                  <span className="line-clamp-1">
                    <span className="font-medium">{agentById(r.agentId)?.name}</span> <span className="text-muted">· {r.task}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Badge tone={r.status === "succeeded" ? "pos" : r.status === "failed" ? "neg" : r.status === "running" ? "accent" : "warn"}>{r.status.replace("_", " ")}</Badge>
                    <span className="text-[12px] text-muted">{ago(r.startedAt)}</span>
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

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Acquisition pipeline funnel" href="/pipeline">
          {funnel.length ? <HBar data={funnel} height={Math.max(120, funnel.length * 26)} /> : <Empty>Pipeline is empty</Empty>}
        </Card>
        <Card title="Contract spending trend (your NAICS)" href="/awards">
          {snapshot?.overTime?.length ? (
            <>
              <VBar forecastKey data={[...snapshot.overTime.map((r) => ({ name: `FY${r.fiscalYear.slice(-2)}`, value: r.amount })), ...(snapshot.forecast ? [{ name: `FY${snapshot.forecast.fiscalYear.slice(-2)}*`, value: snapshot.forecast.amount, forecast: true }] : [])]} />
              <div className="mt-1 text-[12px] text-muted">USAspending.gov obligations. * dashed = simple trend prediction, not a contract. Current FY is partial.</div>
            </>
          ) : (
            <Empty>Run Market Forecasting to load USAspending trends.</Empty>
          )}
        </Card>
      </div>

      <Card title="Latest intelligence findings" href="/agents">
        {latestFindings.length ? (
          <ul className="grid gap-x-6 gap-y-1.5 md:grid-cols-2">
            {latestFindings.map((f) => (
              <li key={f.id} className="text-[13.5px]">
                <div className="flex items-center gap-1.5">
                  <Badge tone={f.kind === "risk" ? "neg" : f.isPrediction ? "accent" : f.kind === "amendment" ? "warn" : "neutral"}>{f.isPrediction ? "prediction" : f.kind.replace("_", " ")}</Badge>
                  {f.opportunityId ? <Link href={`/opportunities/${f.opportunityId}`} className="line-clamp-1 font-medium hover:text-accent">{f.title}</Link> : <span className="line-clamp-1 font-medium">{f.title}</span>}
                </div>
                <div className="line-clamp-1 text-[12.5px] text-muted">{agentById(f.agentId)?.name} · {ago(f.at)} · {f.detail}</div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No findings yet</Empty>
        )}
      </Card>
      <p className="text-[12px] leading-relaxed text-muted">
        Scores rank opportunities against your profile; they are not win probabilities. Potential values are estimates and never mixed with booked revenue. Capital efficiency (profit ÷ peak capital) of top item: {pct(top[0]?.capitalEfficiency ?? null)}. Classes: <ClassBadge value="verified_open" /> <ClassBadge value="prospect_lead" /> <ClassBadge value="supplier_registration" /> <ClassBadge value="predicted" />
      </p>
    </div>
  );
}
