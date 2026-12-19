// CEO Command Center on PixelSpun OS. Every figure is computed on the server from the workspace (no invented data):
// revenue is verified collected payments only; demo-environment output carries SIMULATED labels.
import Link from "next/link";
import { Activity, Bot, CircleDollarSign, FileSignature, Gauge, Landmark, Stamp, TrendingUp, Wallet } from "lucide-react";
import { ActionButton } from "@/components/pw/act";
import { AgentAvatar, STATE_LABEL, STATE_TONE } from "@/components/pw/avatar";
import { SimTag, Tag, ago, pct, usd } from "@/components/pw/ui";
import { ActivityFeed, type ActivityItem } from "@/components/os/activity-feed";
import { AgentStatusCard } from "@/components/os/agent-status-card";
import { BentoGrid, type BentoWidget } from "@/components/os/bento-grid";
import { ExecutiveBriefing, type BriefingLine } from "@/components/os/executive-briefing";
import { MetricCard } from "@/components/os/metric-card";
import { ProgressTracker, StageTracker } from "@/components/os/progress-tracker";
import { RevenueChart } from "@/components/os/revenue-chart";
import { TimelineChart } from "@/components/os/timeline-chart";
import { dailySeries, financeSummary, periodStart, REVENUE_TARGETS } from "@/lib/pw/finance";
import { currentStore } from "@/lib/pw/ops";
import type { ProjectStage } from "@/lib/pw/types";
import { agentCards, commandCenter, financeInput, loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

const FLOW: ProjectStage[] = ["received", "requirements", "authorization", "estimating", "planning", "in_production", "quality_review", "revision", "compiling", "documentation", "delivery_approval", "delivered", "paid"];
const STAGE_LABEL = (s: string) => s.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const until = (iso: string) => {
  const d = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return d < 0 ? `overdue ${-d}d` : d === 0 ? "due today" : `due in ${d}d`;
};
const LinkOut = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="inline-flex min-h-8 items-center rounded-lg px-2 text-[12px] text-os-info transition hover:bg-white/[0.04] hover:text-os-text">{children}</Link>
);

export default async function CommandCenterPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const k = commandCenter(w);
  const cards = agentCards(w);
  const enabled = cards.filter((c) => c.agent.enabled);
  const series = dailySeries(financeInput(w), 30);
  const today = financeSummary(financeInput(w), periodStart("day")).gross;
  const target = w.settings.revenueTargetDaily;
  const cap = w.settings.dailyApiCapUsd;
  const empty = w.opportunities.length === 0 && w.payments.length === 0;
  const demo = w.env === "demo";
  const events = [...w.events].sort((a, b) => b.at.localeCompare(a.at));
  const pendingApprovals = w.approvals.filter((a) => a.status === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const openProjects = w.projects.filter((p) => !["delivered", "paid", "cancelled"].includes(p.stage)).sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"));
  const activeTasks = w.tasks.filter((t) => ["pending", "queued", "running", "awaiting_qa"].includes(t.status)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const errored = enabled.filter((c) => c.state === "error");
  const queued = w.tasks.filter((t) => t.status === "queued").length;

  // ── Operational briefing: deterministic sentences computed from the figures above ──
  const lines: BriefingLine[] = [];
  if (w.settings.globalPause) lines.push({ id: "pause", tone: "danger", text: "The workforce is paused by the emergency stop. No queued work will start until you resume.", href: "/workforce/settings", cta: "Settings" });
  if (empty) lines.push({ id: "empty", text: demo ? "No activity yet. Load the demonstration environment to watch the real engine run on clearly labelled sample data." : "No activity yet. Import an opportunity in Opportunity Radar or receive a storefront order to begin.", href: demo ? undefined : "/workforce/radar", cta: "Open Radar" });
  if (pendingApprovals.length) lines.push({ id: "appr", tone: "warning", text: `${pendingApprovals.length} ${pendingApprovals.length === 1 ? "decision is" : "decisions are"} waiting for you. Oldest: “${pendingApprovals[0].title}”, ${ago(pendingApprovals[0].createdAt)}.`, href: "/workforce/approvals", cta: "Review" });
  lines.push({ id: "rev", tone: target && today >= target ? "success" : "default", text: `Collected ${usd(today)} today, ${target ? pct(today / target) : "—"} of the ${usd(target)} daily target. ${usd(k.revenue.month)} verified this month.`, href: "/workforce/revenue", cta: "Revenue" });
  if (k.enabledAgents) lines.push({ id: "agents", text: `${k.activeAgents} of ${k.enabledAgents} enabled agents are working; utilization ${pct(k.utilization)}${queued ? `, ${queued} task${queued === 1 ? "" : "s"} queued` : ""}.`, href: "/workforce/agents", cta: "Agents" });
  if (errored.length) lines.push({ id: "err", tone: "danger", text: `${errored.length} agent${errored.length === 1 ? " is" : "s are"} in an error state: ${errored.map((c) => c.agent.name).join(", ")}.`, href: `/workforce/agents/${errored[0].agent.id}`, cta: "Inspect" });
  if (k.apiToday > cap * 0.8) lines.push({ id: "api", tone: "warning", text: `API spend is ${usd(k.apiToday)} today, ${pct(k.apiToday / cap)} of the ${usd(cap)} daily cap.`, href: "/workforce/settings", cta: "Caps" });
  const nextDue = openProjects.find((p) => p.dueAt);
  if (nextDue?.dueAt) lines.push({ id: "due", text: `Next delivery: “${nextDue.title}”, ${until(nextDue.dueAt)}, currently in ${STAGE_LABEL(nextDue.stage).toLowerCase()}.`, href: "/workforce/projects", cta: "Projects" });
  const headline = pendingApprovals.length ? `${pendingApprovals.length} item${pendingApprovals.length === 1 ? " needs" : "s need"} your decision. Everything below is verified data from the workforce engine.` : "Nothing needs your decision right now. Everything below is verified data from the workforce engine.";

  const feed: ActivityItem[] = events.map((e) => ({ id: e.id, actor: e.agentId, message: e.message, at: e.at, simulated: e.simulated, href: `/workforce/agents/${e.agentId}`, tone: e.type === "task_failed" ? "danger" : e.type === "awaiting_approval" ? "warning" : e.type === "task_completed" || e.type === "promoted" ? "success" : "default" }));
  const agentGrid = (list: typeof cards, compact?: boolean) => (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((c) => (
        <AgentStatusCard key={c.agent.id} href={`/workforce/agents/${c.agent.id}`} name={c.agent.name} code={c.agent.id.slice(5)} role={compact ? undefined : c.agent.title}
          stateLabel={STATE_LABEL[c.state]} tone={STATE_TONE[c.state]} live task={c.currentTask?.title} compact={compact}
          avatar={<AgentAvatar seed={c.agent.avatarSeed} color={c.dept.color} state={c.state} size={36} title={c.agent.name} />} />
      ))}
    </div>
  );
  const approvalsList = (n?: number) => pendingApprovals.length === 0 ? <p className="py-6 text-center text-[13px] text-os-text2">No approvals waiting.</p> : (
    <ul className="space-y-1.5">
      {pendingApprovals.slice(0, n).map((a) => (
        <li key={a.id}>
          <Link href="/workforce/approvals" className="flex items-start gap-3 rounded-2xl border border-white/[0.05] bg-white/[0.02] px-3 py-2.5 transition hover:border-white/[0.12] hover:bg-white/[0.04]">
            <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-os-warning" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{a.title}</span>
              <span className="block truncate text-[11.5px] text-os-text2">{STAGE_LABEL(a.kind)} · {a.requestedBy} · {ago(a.createdAt)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
  const upcoming = (n?: number) => (
    <div className="space-y-3">
      {openProjects.length === 0 && activeTasks.length === 0 && <p className="py-6 text-center text-[13px] text-os-text2">No open projects or queued tasks.</p>}
      {openProjects.slice(0, n).map((p) => (
        <Link key={p.id} href="/workforce/projects" className="block rounded-2xl border border-white/[0.05] bg-white/[0.02] px-3 py-2.5 transition hover:border-white/[0.12]">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[13px] font-medium">{p.title}</span>
            {p.dueAt && <span className={`shrink-0 text-[11.5px] ${new Date(p.dueAt).getTime() < Date.now() ? "text-os-danger" : "text-os-text2"}`}>{until(p.dueAt)}</span>}
          </div>
          <div className="mb-2 mt-0.5 text-[11.5px] text-os-text2">{STAGE_LABEL(p.stage)}{p.blockedReason ? ` · ${p.blockedReason}` : ""}</div>
          <StageTracker stages={FLOW.map(STAGE_LABEL)} current={Math.max(0, FLOW.indexOf(p.stage))} />
        </Link>
      ))}
      {activeTasks.length > 0 && (
        <div>
          <div className="os-label mb-1.5 mt-1">Active tasks · {activeTasks.length}</div>
          <ul className="divide-y divide-white/[0.05]">
            {activeTasks.slice(0, n ? 4 : undefined).map((t) => (
              <li key={t.id} className="flex items-center gap-2 py-1.5 text-[12.5px]">
                <span className="w-24 shrink-0 truncate font-mono text-[11px] text-os-accent">{t.agentId ?? "unassigned"}</span>
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <span className="shrink-0 text-[11px] capitalize text-os-text2">{t.status.replace("_", " ")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
  const vitals: [string, string, string?][] = [
    ["Marketplace & processing fees", usd(k.marketplaceFees)],
    ["Pending proposals", String(k.pendingProposals), "Drafted / awaiting approval"],
    ["Proposal conversion", pct(k.conversion), "Won ÷ submitted"],
    ["Completed projects", String(k.completedProjects)],
    ["Idle agents", String(k.idleAgents)],
    ["Customer satisfaction", k.satisfaction ? `${k.satisfaction.avg}★` : "—", k.satisfaction ? `${k.satisfaction.count} verified reviews` : "No verified reviews yet"],
    ["QA score (avg)", k.qa === null || k.qa === undefined ? "—" : String(k.qa)],
  ];

  const widgets: BentoWidget[] = [
    {
      id: "briefing", title: "Executive briefing", span: 8, rows: 3, minSpan: 6, bare: true,
      children: <ExecutiveBriefing name={process.env.PW_OPERATOR_NAME?.trim() || null} lines={lines} headline={headline} source={`Computed from workspace data${demo ? " · demo" : ""}`} />,
    },
    {
      id: "target", title: "Revenue target", eyebrow: "Verified only", span: 4, rows: 3, bare: true,
      children: (
        <div className="flex h-full flex-col">
          <MetricCard label="Today collected" value={today} format="usd" tone="success" size="lg" icon={<Wallet size={13} />} sub={`of ${usd(target)} daily target`} />
          <ProgressTracker className="mt-4" value={target ? today / target : 0} tone="success" label="Daily target" detail={target ? pct(today / target) : "—"} />
          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Daily revenue target">
            {REVENUE_TARGETS.map((t) => <ActionButton key={t} action="save_settings" input={{ revenueTargetDaily: t }} variant={t === target ? "primary" : "ghost"} className="min-h-8 px-2.5 py-1 text-[12px]">{usd(t, true)}/day</ActionButton>)}
          </div>
          <dl className="mt-auto space-y-1.5 border-t border-white/[0.06] pt-3 text-[12.5px]">
            <div className="flex justify-between gap-2"><dt className="text-os-text2">Contracted (not yet collected)</dt><dd className="tabular-nums">{usd(k.classes.contracted)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-os-text2">Pending payment</dt><dd className="tabular-nums">{usd(k.classes.pendingPayment)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="flex items-center gap-1.5 text-os-text2">Pipeline estimate <Tag>Estimate</Tag></dt><dd className="tabular-nums">{usd(k.classes.estimated)}</dd></div>
          </dl>
        </div>
      ),
    },
    { id: "m-week", title: "This week", span: 3, bare: true, children: <MetricCard label="This week" value={k.revenue.week} format="usd" tone="success" icon={<TrendingUp size={13} />} sub="Collected" /> },
    { id: "m-month", title: "This month", span: 3, bare: true, children: <MetricCard label="This month" value={k.revenue.month} format="usd" tone="success" icon={<CircleDollarSign size={13} />} sub={`Net ${usd(k.monthNet)}`} /> },
    { id: "m-life", title: "Lifetime", span: 3, bare: true, children: <MetricCard label="Lifetime" value={k.revenue.lifetime} format="usd-compact" tone="success" icon={<Landmark size={13} />} sub="Verified collected" /> },
    { id: "m-net", title: "Net operating profit", span: 3, bare: true, children: <MetricCard label="Net operating profit" value={k.netProfit} format="usd" tone={k.netProfit >= 0 ? "success" : "danger"} icon={<Gauge size={13} />} sub="After fees, refunds, API & costs" /> },
    { id: "m-api", title: "API expenditure", span: 3, bare: true, children: <MetricCard label="API expenditure" value={k.apiSpend} format="usd" tone={k.apiToday > cap * 0.8 ? "warning" : "default"} icon={<Activity size={13} />} sub={`Today ${usd(k.apiToday)} of ${usd(cap)} cap`} /> },
    { id: "m-approvals", title: "Pending approvals", span: 3, bare: true, children: <MetricCard label="Pending approvals" value={k.pendingApprovals} tone={k.pendingApprovals ? "warning" : "default"} icon={<Stamp size={13} />} href="/workforce/approvals" sub="Open Approval Center →" /> },
    { id: "m-contracts", title: "Active contracts", span: 3, bare: true, children: <MetricCard label="Active contracts" value={k.activeContracts} tone="info" icon={<FileSignature size={13} />} sub={`${k.completedProjects} project${k.completedProjects === 1 ? "" : "s"} completed`} /> },
    { id: "m-agents", title: "Active agents", span: 3, bare: true, children: <MetricCard label="Active agents" value={k.activeAgents} tone="accent" icon={<Bot size={13} />} sub={`${k.enabledAgents} enabled · utilization ${pct(k.utilization)}`} /> },
    {
      id: "revenue", title: "Collected revenue", eyebrow: "Last 30 days", span: 8, rows: 3, minSpan: 6, actions: <LinkOut href="/workforce/revenue">Revenue →</LinkOut>,
      children: <RevenueChart data={series} series={[{ key: "collected", label: "Collected", color: "#68D5A0" }, { key: "net", label: "Net operating profit", color: "#A5B4FC" }]} height={230} />,
      expanded: <RevenueChart data={series} series={[{ key: "collected", label: "Collected", color: "#68D5A0" }, { key: "net", label: "Net operating profit", color: "#A5B4FC" }]} height={420} />,
    },
    { id: "approvals", title: "Approval queue", eyebrow: `${pendingApprovals.length} pending`, span: 4, rows: 3, actions: <LinkOut href="/workforce/approvals">All →</LinkOut>, children: approvalsList(5), expanded: approvalsList() },
    {
      id: "agents", title: "Agent status", eyebrow: `${k.activeAgents} working · ${k.idleAgents} idle`, span: 8, rows: 3, minSpan: 6, actions: <LinkOut href="/workforce/agents">All agents →</LinkOut>,
      children: enabled.length ? agentGrid(enabled, true) : <p className="py-6 text-center text-[13px] text-os-text2">No agents enabled.</p>,
      expanded: agentGrid(cards),
    },
    { id: "upcoming", title: "Upcoming work", eyebrow: `${openProjects.length} open projects`, span: 4, rows: 3, actions: <LinkOut href="/workforce/production">Pipeline →</LinkOut>, children: upcoming(3), expanded: upcoming() },
    {
      id: "timeline", title: "Operational timeline", eyebrow: demo ? "Agent events · simulated in demo" : "Agent events", span: 6, rows: 3, minSpan: 4,
      children: <TimelineChart events={events.map((e) => ({ at: e.at, type: e.type }))} height={200} />,
      expanded: <TimelineChart events={events.map((e) => ({ at: e.at, type: e.type }))} height={400} initial="7d" />,
    },
    {
      id: "activity", title: "Live activity", eyebrow: "From backend execution events", span: 6, rows: 3, minSpan: 4,
      children: <ActivityFeed items={feed} limit={6} simTag={<SimTag />} empty="No agent activity recorded." />,
      expanded: <ActivityFeed items={feed} limit={60} simTag={<SimTag />} empty="No agent activity recorded." />,
    },
    {
      id: "vitals", title: "Operating vitals", span: 6, rows: 2, minSpan: 4,
      children: (
        <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
          {vitals.map(([l, v, s]) => (
            <div key={l} className="flex items-baseline justify-between gap-3 border-b border-white/[0.05] py-2">
              <dt className="min-w-0 text-[12.5px] text-os-text2">{l}{s && <span className="block text-[11px] text-os-text2/70">{s}</span>}</dt>
              <dd className="os-metric shrink-0 text-[17px]">{v}</dd>
            </div>
          ))}
        </dl>
      ),
    },
    {
      id: "hq", title: "Headquarters", eyebrow: `Level ${k.hq.level}`, span: 6, rows: 2, minSpan: 4, actions: <LinkOut href="/workforce/hq">Enter HQ →</LinkOut>,
      children: (
        <div>
          <div className="os-metric text-[34px] leading-none text-os-accent">L{k.hq.level} <span className="text-[20px] text-os-text2">{k.hq.name}</span></div>
          <p className="mt-2 text-[12.5px] text-os-text2">{usd(k.netCollected)} verified net collected revenue</p>
          <ProgressTracker className="mt-4" value={k.hq.progress} label={k.hq.next ? `Next: ${k.hq.next.name}` : "Maximum level"} detail={k.hq.next ? usd(k.hq.next.milestoneUsd) : undefined} />
          <p className="mt-3 text-[12.5px] text-os-text2">Agent slots <span className="tabular-nums text-os-text">{k.enabledAgents} / {k.slots.slots}</span>{k.slots.next && ` · ${k.slots.next.unlock} at ${usd(k.slots.next.atUsd)}`}</p>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-[1680px]">
      <BentoGrid
        layoutKey="ceo-command-center:v1"
        widgets={widgets}
        toolbarStart={
          <div className="flex flex-wrap items-center gap-2">
            <span className="os-label hidden sm:inline">CEO Command Center</span>
            {demo && <ActionButton action="seed_demo" variant={empty ? "primary" : "ghost"} confirm={empty ? undefined : "Reset the demonstration environment and reload sample data?"} className="min-h-8 py-1 text-[12px]">{empty ? "Load demonstration data" : "Reset demo data"}</ActionButton>}
          </div>
        }
      />
    </div>
  );
}
