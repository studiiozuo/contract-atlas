import Link from "next/link";
import { ActionButton } from "@/components/pw/act";
import { AgentAvatar, STATE_LABEL, STATE_TONE } from "@/components/pw/avatar";
import { RevenueChart } from "@/components/pw/charts";
import { Bar, Empty, Kpi, PageTitle, Panel, SimTag, Tag, ago, pct, usd } from "@/components/pw/ui";
import { dailySeries, financeSummary, periodStart, REVENUE_TARGETS } from "@/lib/pw/finance";
import { currentStore } from "@/lib/pw/ops";
import { agentCards, commandCenter, financeInput, loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

export default async function CommandCenterPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const k = commandCenter(w);
  const cards = agentCards(w).filter((c) => c.agent.enabled);
  const series = dailySeries(financeInput(w), 30);
  const today = financeSummary(financeInput(w), periodStart("day")).gross;
  const target = w.settings.revenueTargetDaily;
  const empty = w.opportunities.length === 0 && w.payments.length === 0;
  const recent = [...w.events].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);

  return (
    <div className="space-y-4">
      <PageTitle
        kicker="CEO Command Center"
        title="Workforce operations"
        sub="All revenue figures are verified collected payments (confirmed with a reference). Proposals, estimates and unsigned contracts are never counted as revenue."
        actions={w.env === "demo" && <ActionButton action="seed_demo" variant={empty ? "primary" : "ghost"} confirm={empty ? undefined : "Reset the demonstration environment and reload sample data?"}>{empty ? "Load demonstration data" : "Reset demo data"}</ActionButton>}
      />
      {empty && (
        <Panel>
          <Empty title="No activity yet">
            {w.env === "demo" ? "Load the demonstration environment to see the full workflow run on sample data — the real engine with simulated, clearly-labelled agent output." : "Import an opportunity in Opportunity Radar or receive a storefront order to begin."}
          </Empty>
        </Panel>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Today collected" value={usd(k.revenue.day)} tone="emerald" />
        <Kpi label="This week" value={usd(k.revenue.week)} tone="emerald" />
        <Kpi label="This month" value={usd(k.revenue.month)} tone="emerald" />
        <Kpi label="Lifetime" value={usd(k.revenue.lifetime, true)} tone="emerald" />
        <Kpi label="Net operating profit" value={usd(k.netProfit)} tone={k.netProfit >= 0 ? "emerald" : "red"} sub="After fees, refunds, API & costs" />
        <Kpi label="API expenditure" value={usd(k.apiSpend)} sub={`Today ${usd(k.apiToday)} of ${usd(w.settings.dailyApiCapUsd)} cap`} tone={k.apiToday > w.settings.dailyApiCapUsd * 0.8 ? "amber" : "fg"} />
        <Kpi label="Marketplace & processing fees" value={usd(k.marketplaceFees)} />
        <Kpi label="Active contracts" value={k.activeContracts} tone="cyan" />
        <Kpi label="Pending proposals" value={k.pendingProposals} sub="Drafted / awaiting approval" />
        <Kpi label="Proposal conversion" value={pct(k.conversion)} sub="Won ÷ submitted" />
        <Kpi label="Completed projects" value={k.completedProjects} />
        <Kpi label="Pending approvals" value={k.pendingApprovals} tone={k.pendingApprovals ? "amber" : "fg"} sub={<Link href="/workforce/approvals" className="text-pw-cyan">Open Approval Center →</Link>} />
        <Kpi label="Active agents" value={k.activeAgents} tone="violet" sub={`${k.enabledAgents} enabled`} />
        <Kpi label="Idle agents" value={k.idleAgents} />
        <Kpi label="Agent utilization" value={pct(k.utilization)} />
        <Kpi label="Customer satisfaction" value={k.satisfaction ? `${k.satisfaction.avg}★` : "—"} sub={k.satisfaction ? `${k.satisfaction.count} verified reviews` : "No verified reviews yet"} />
        <Kpi label="QA score (avg)" value={k.qa ?? "—"} />
        <Kpi label="Headquarters" value={`L${k.hq.level}`} tone="violet" sub={k.hq.name} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Revenue target" className="lg:col-span-1" action={<Tag tone="muted">Verified only</Tag>}>
          <div className="font-display text-[34px] font-bold tabular-nums text-pw-emerald">{usd(today)}</div>
          <div className="text-[12px] text-pw-muted">collected today of {usd(target)} daily target</div>
          <Bar value={target ? today / target : 0} tone="emerald" className="mt-3 h-2" />
          <div className="mt-4 flex flex-wrap gap-1.5">
            {REVENUE_TARGETS.map((t) => (
              <ActionButton key={t} action="save_settings" input={{ revenueTargetDaily: t }} variant={t === target ? "primary" : "ghost"} className="px-2 py-1 text-[11.5px]">{usd(t, true)}/day</ActionButton>
            ))}
          </div>
          <div className="mt-4 border-t border-pw-line pt-3 text-[12px] text-pw-muted">
            <div className="flex justify-between"><span>Contracted (not yet collected)</span><span className="tabular-nums text-pw-fg">{usd(k.classes.contracted)}</span></div>
            <div className="flex justify-between"><span>Pending payment</span><span className="tabular-nums text-pw-fg">{usd(k.classes.pendingPayment)}</span></div>
            <div className="flex justify-between"><span>Pipeline estimate <Tag>Estimate</Tag></span><span className="tabular-nums text-pw-fg">{usd(k.classes.estimated)}</span></div>
          </div>
        </Panel>
        <Panel title="Collected revenue — last 30 days" className="lg:col-span-2">
          <RevenueChart data={series} series={[{ key: "collected", label: "Collected", color: "#10b981" }, { key: "net", label: "Net operating profit", color: "#8b5cf6" }]} />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Headquarters level" action={<Link href="/workforce/hq" className="text-[12px] text-pw-cyan">Enter HQ →</Link>}>
          <div className="font-display text-[20px] font-bold">Level {k.hq.level} · {k.hq.name}</div>
          <div className="mt-1 text-[12px] text-pw-muted">{usd(k.netCollected)} verified net collected revenue</div>
          <Bar value={k.hq.progress} className="mt-3 h-2" />
          <div className="mt-1 text-[11.5px] text-pw-muted">{k.hq.next ? `Next: ${k.hq.next.name} at ${usd(k.hq.next.milestoneUsd)}` : "Maximum level"}</div>
          <div className="mt-3 text-[12px] text-pw-muted">Agent slots: <span className="text-pw-fg">{k.enabledAgents} / {k.slots.slots}</span>{k.slots.next && ` · ${k.slots.next.unlock} at ${usd(k.slots.next.atUsd)}`}</div>
        </Panel>
        <Panel title="Workforce status" className="lg:col-span-2" action={<Link href="/workforce/agents" className="text-[12px] text-pw-cyan">All agents →</Link>}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {cards.map((c) => (
              <Link key={c.agent.id} href={`/workforce/agents/${c.agent.id}`} className="flex items-center gap-2 rounded-lg border border-pw-line bg-pw-panel2/60 p-2 hover:border-pw-violet/50">
                <AgentAvatar seed={c.agent.avatarSeed} color={c.dept.color} state={c.state} size={34} />
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-semibold">{c.agent.name} <span className="text-pw-muted">{c.agent.id.slice(5)}</span></div>
                  <Tag tone={STATE_TONE[c.state]}>{STATE_LABEL[c.state]}</Tag>
                </div>
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title="Live activity" action={<span className="text-[11px] text-pw-muted">From backend execution events</span>}>
        {recent.length === 0 ? <div className="text-[12.5px] text-pw-muted">No agent activity recorded.</div> : (
          <ul className="divide-y divide-pw-line">
            {recent.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-1.5 text-[12.5px]">
                <span className="w-20 shrink-0 font-mono text-[11px] text-pw-violet-hi">{e.agentId}</span>
                <span className="min-w-0 flex-1 truncate">{e.message}</span>
                {e.simulated && <SimTag />}
                <span className="shrink-0 text-[11px] text-pw-muted">{ago(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
