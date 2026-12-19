import Link from "next/link";
import { ActionButton } from "@/components/pw/act";
import { AgentAvatar, STATE_LABEL, STATE_TONE } from "@/components/pw/avatar";
import { CustomAgentForm, PermissionChangeForm, type ToolOpt } from "@/components/pw/b-agent-forms";
import { HBars } from "@/components/pw/charts";
import { Bar, EstimateTag, Kpi, PageTitle, Panel, SimTag, Tag, cx, pct, usd } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { BADGES, HIRING_MILESTONES, projectedMonthlyCost, qualityScore } from "@/lib/pw/progression";
import { TOOL_REGISTRY } from "@/lib/pw/roster";
import { agentCards, hqStatus, loadWorkspace, type AgentCard, type Workspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

/** Quality of the last five reviewed tasks minus quality of earlier ones (needs ≥ 2 reviews each side). */
function improvement(w: Workspace, agentId: string): number | null {
  const mine = new Set(w.tasks.filter((t) => t.agentId === agentId).map((t) => t.id));
  const rs = w.reviews.filter((r) => mine.has(r.taskId)).sort((a, b) => a.at.localeCompare(b.at));
  if (rs.length < 4) return null;
  const recent = rs.slice(-5);
  const earlier = rs.slice(0, Math.max(0, rs.length - 5));
  if (earlier.length < 2) return null;
  return Math.round(((qualityScore(recent.map((r) => r.score)) ?? 0) - (qualityScore(earlier.map((r) => r.score)) ?? 0)) * 10) / 10;
}

function Metric({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-pw-line/50 py-1 last:border-0">
      <span className="text-pw-muted">{k}</span>
      <span className="tabular-nums text-pw-fg">{v}</span>
    </div>
  );
}

function Scorecard({ c, pendingActivation }: { c: AgentCard; pendingActivation: boolean }) {
  const a = c.agent;
  const toLevel = c.nextLevelTasks ? Math.min(1, c.approved / c.nextLevelTasks) : 1;
  if (!a.enabled) {
    return (
      <div className="rounded-xl border border-dashed border-pw-line bg-pw-panel2/40 p-3">
        <div className="flex items-center gap-3">
          <AgentAvatar seed={a.avatarSeed} color={c.dept.color} state="offline" size={40} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium">{a.name} <span className="text-pw-muted">· {a.id}</span></div>
            <div className="truncate text-[11.5px] text-pw-muted">{a.title}</div>
          </div>
          <Tag>{a.custom ? "Custom template" : "Template"}</Tag>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-pw-muted">
          <span>Not billable · no work assigned</span>
          {pendingActivation ? <Tag tone="amber">Activation pending approval</Tag> : <a href="#recruit" className="text-pw-violet-hi hover:underline">Recruitment Center →</a>}
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-pw-line bg-pw-panel2/60 p-3">
      <div className="flex items-start gap-3">
        <AgentAvatar seed={a.avatarSeed} color={c.dept.color} state={c.state} size={44} />
        <div className="min-w-0 flex-1">
          <Link href={`/workforce/agents/${a.id}`} className="block truncate text-[13.5px] font-medium hover:text-pw-violet-hi">
            {a.name} <span className="text-pw-muted">· {a.id}</span>
          </Link>
          <div className="truncate text-[11.5px] text-pw-muted">{a.title}</div>
          <div className="mt-1 flex flex-wrap gap-1">
            <Tag tone={STATE_TONE[c.state]}>{STATE_LABEL[c.state]}</Tag>
            {c.stateSimulated && <SimTag />}
            <Tag tone="violet">L{a.level} · {c.rank}</Tag>
            {a.core && <Tag>Core</Tag>}
          </div>
        </div>
      </div>
      <div className="mt-2.5">
        <div className="mb-1 flex justify-between text-[11px] text-pw-muted">
          <span>{c.xp} XP</span>
          <span>{c.nextLevelTasks ? `${c.approved}/${c.nextLevelTasks} approved to next level` : "Max level"}</span>
        </div>
        <Bar value={toLevel} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-4 text-[11.5px]">
        <div>
          <Metric k="Approved / assigned" v={`${c.approved}/${c.assigned}`} />
          <Metric k="Failed" v={c.failed} />
          <Metric k="Revisions" v={c.revisions} />
          <Metric k="Avg completion" v={c.avgMinutes === null ? "—" : `${c.avgMinutes}m`} />
          <Metric k="Quality" v={c.quality === null ? "—" : Math.round(c.quality)} />
          <Metric k="Client acceptance" v={pct(c.acceptance)} />
        </div>
        <div>
          <Metric k="Revenue (attr.)" v={usd(c.revenue)} />
          <Metric k="API cost" v={usd(c.apiCost)} />
          <Metric k="Net profit" v={<span className={c.profit < 0 ? "text-pw-red" : ""}>{usd(c.profit)}</span>} />
          <Metric k="Approved today" v={c.todayApproved} />
          <Metric k="Workload" v={`${c.workload} open`} />
          <Metric k="Tool calls" v={Object.values(c.toolUse).reduce((x, y) => x + y, 0)} />
        </div>
      </div>
      <div className="mt-2 text-[11.5px] text-pw-muted">
        <span className="text-pw-fg/80">Current:</span> {c.currentTask ? c.currentTask.title : "No active task"}
        {c.currentProject && <> · {c.currentProject.title}</>}
      </div>
      <div className="mt-1 text-[11.5px] text-pw-muted"><span className="text-pw-fg/80">Next promotion:</span> {c.nextPromotion}</div>
      {c.badges.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">{c.badges.map((b) => <Tag key={b} tone="emerald">{BADGES[b]?.label ?? b}</Tag>)}</div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <ActionButton action="pause_agent" input={{ id: a.id, paused: !a.paused }} variant={a.paused ? "success" : "ghost"} className="!py-1 text-[12px]">
          {a.paused ? "Resume" : "Pause"}
        </ActionButton>
        <Link href={`/workforce/agents/${a.id}`} className="text-[12px] text-pw-violet-hi hover:underline">Profile →</Link>
      </div>
    </div>
  );
}

function Board({ title, rows, color, format, empty, note }: { title: string; rows: { label: string; value: number }[]; color: "#10b981" | "#8b5cf6"; format: "usd" | "num"; empty: string; note?: string }) {
  return (
    <Panel title={title}>
      {rows.length ? <HBars data={rows} color={color} format={format} /> : <p className="py-6 text-center text-[12px] text-pw-muted">{empty}</p>}
      {note && <p className="mt-2 text-[11px] text-pw-muted">{note}</p>}
    </Panel>
  );
}

export default async function AgentsPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const cards = agentCards(w);
  const st = hqStatus(w);
  const enabled = cards.filter((c) => c.agent.enabled);
  const templates = cards.filter((c) => !c.agent.enabled);
  const pendingAct = new Set(w.approvals.filter((a) => a.kind === "agent_activation" && a.status === "pending").map((a) => a.entityId));
  const price = Number(process.env.XAI_PRICE_OUTPUT_PER_M ?? 15);
  const tools: ToolOpt[] = Object.entries(TOOL_REGISTRY).map(([id, t]) => ({ id, ...t }));
  const demo = w.env === "demo";
  const lbl = (c: AgentCard) => `${c.agent.name} ${c.agent.id.slice(-3)}`;
  const top = (xs: { label: string; value: number }[]) => xs.sort((a, b) => b.value - a.value).slice(0, 6);

  const revenue = top(enabled.filter((c) => c.revenue > 0).map((c) => ({ label: lbl(c), value: c.revenue })));
  const quality = top(enabled.filter((c) => c.quality !== null).map((c) => ({ label: lbl(c), value: Math.round(c.quality!) })));
  const efficient = top(
    enabled.map((c) => {
      const appr = w.tasks.filter((t) => t.agentId === c.agent.id && t.status === "approved");
      return { c, n: appr.length, first: appr.filter((t) => t.attempts <= 1).length };
    }).filter((x) => x.n >= 2).map((x) => ({ label: lbl(x.c), value: Math.round((x.first / x.n) * 100) })),
  );
  const fastest = enabled.filter((c) => c.avgMinutes !== null && c.avgMinutes > 0).map((c) => ({ label: lbl(c), value: c.avgMinutes! })).sort((a, b) => a.value - b.value).slice(0, 6);
  const improved = top(enabled.map((c) => ({ label: lbl(c), value: improvement(w, c.agent.id) })).filter((x): x is { label: string; value: number } => x.value !== null && x.value > 0));
  const deptPerf = w.departments.map((d) => ({ label: d.id[0].toUpperCase() + d.id.slice(1), value: cards.filter((c) => c.dept.id === d.id).reduce((a, c) => a + c.approved, 0) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-5">
      <PageTitle
        kicker="Agent Workforce"
        title="Twenty Grok agents, six departments"
        sub="Every metric below is computed from recorded tasks, quality reviews and reconciled payments. Rank is recognition only — it never grants permissions, tools or spending authority. Permission changes always go through the Approval Center."
      />
      {demo && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-pw-amber/30 bg-pw-amber/5 px-3 py-2 text-[12px] text-pw-amber">
          <SimTag /> Demonstration workspace — task outputs here were generated without Grok and are not real completed work.
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Active agents" value={`${enabled.length}/${cards.length}`} sub={`${templates.length} available templates`} tone="violet" />
        <Kpi label="Agent slots" value={`${enabled.length}/${st.slots.slots}`} sub={st.slots.next ? `${st.slots.next.slots} at ${usd(st.slots.next.atUsd)} verified` : "All milestones reached"} tone="cyan" />
        <Kpi label="Approved tasks" value={cards.reduce((a, c) => a + c.approved, 0)} sub={`${cards.reduce((a, c) => a + c.workload, 0)} open`} tone="emerald" />
        <Kpi label="Paused" value={enabled.filter((c) => c.agent.paused).length + w.departments.filter((d) => d.paused).length} sub="agents + departments" tone="amber" />
      </div>

      <div className="space-y-4">
        {w.departments.map((d) => {
          const members = cards.filter((c) => c.dept.id === d.id).sort((a, b) => Number(b.agent.enabled) - Number(a.agent.enabled) || a.agent.id.localeCompare(b.agent.id));
          return (
            <Panel
              key={d.id}
              id={`dept-${d.id}`}
              title={
                <span className="flex items-center gap-2">
                  <span className="inline-block size-2.5 rounded-full" style={{ background: d.color }} />
                  {d.name}
                  <span className="font-normal normal-case tracking-normal text-pw-muted">· {members.filter((m) => m.agent.enabled).length} active / {members.length}</span>
                  {d.paused && <Tag tone="amber">Department paused</Tag>}
                </span>
              }
              action={
                <ActionButton action="pause_department" input={{ id: d.id, paused: !d.paused }} variant={d.paused ? "success" : "ghost"} className="!py-1 text-[12px]" confirm={d.paused ? undefined : `Pause every agent in ${d.name}? Running tasks finish their current step, then stop.`}>
                  {d.paused ? "Resume department" : "Pause department"}
                </ActionButton>
              }
            >
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {members.map((c) => <Scorecard key={c.agent.id} c={c} pendingActivation={pendingAct.has(c.agent.id)} />)}
              </div>
            </Panel>
          );
        })}
      </div>

      <div>
        <h2 className="mb-3 font-display text-[15px] font-semibold">Workforce leaderboard</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Board title="Highest revenue" rows={revenue} color="#10b981" format="usd" empty="No reconciled revenue attributed yet." note="Attributed from verified collected payments by task effort weight." />
          <Board title="Highest quality" rows={quality} color="#8b5cf6" format="num" empty="No quality reviews yet." note="Mean QA score of reviewed tasks." />
          <Board title="Most efficient" rows={efficient} color="#8b5cf6" format="num" empty="Needs ≥ 2 approved tasks per agent." note="% of approved tasks accepted on the first attempt." />
          <Board title="Fastest approved delivery" rows={fastest} color="#8b5cf6" format="num" empty="No timed approved tasks yet (demo tasks finish instantly)." note="Average minutes from start to finish — lower is faster." />
          <Board title="Most improved" rows={improved} color="#10b981" format="num" empty="Needs 7+ reviews per agent to compare." note="QA points: last 5 reviews vs. earlier reviews." />
          <Board title="Department performance" rows={deptPerf} color="#8b5cf6" format="num" empty="No approved tasks yet." note="Approved tasks per department." />
        </div>
      </div>

      <Panel id="recruit" title="Recruitment Center" action={<Tag tone="cyan">{enabled.length}/{st.slots.slots} slots used</Tag>}>
        <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div>
            <div className="mb-2 text-[12px] text-pw-muted">Slots unlock with verified net collected revenue ({usd(st.netCollected)} so far). Activation always needs your approval.</div>
            <ol className="space-y-1.5">
              {HIRING_MILESTONES.map((m) => {
                const reached = st.netCollected >= m.atUsd;
                return (
                  <li key={m.atUsd} className={cx("flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12px]", reached ? "border-pw-emerald/40 bg-pw-emerald/5" : "border-pw-line")}>
                    <span className={cx("size-2 rounded-full", reached ? "bg-pw-emerald" : "bg-pw-line")} />
                    <span className="w-14 tabular-nums text-pw-muted">{usd(m.atUsd, true)}</span>
                    <span className="flex-1">{m.unlock}</span>
                    <span className="tabular-nums text-pw-fg/80">{m.slots}</span>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="min-w-0">
            {templates.length === 0 ? (
              <p className="text-[12px] text-pw-muted">Every agent is active.</p>
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
                <table className="w-full min-w-[560px] text-[12.5px]">
                  <thead>
                    <tr className="border-b border-pw-line text-left text-[10.5px] uppercase tracking-wider text-pw-muted">
                      <th className="px-2 py-2">Template</th>
                      <th className="px-2 py-2">Department</th>
                      <th className="px-2 py-2">Projected cost</th>
                      <th className="px-2 py-2"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {templates.map((c) => {
                      const full = enabled.length >= st.slots.slots;
                      return (
                        <tr key={c.agent.id} className="border-b border-pw-line/50">
                          <td className="px-2 py-2">
                            <div className="flex items-center gap-2">
                              <AgentAvatar seed={c.agent.avatarSeed} color={c.dept.color} state="offline" size={28} />
                              <div className="min-w-0">
                                <div className="truncate">{c.agent.name} <span className="text-pw-muted">· {c.agent.id}</span></div>
                                <div className="truncate text-[11px] text-pw-muted">{c.agent.title}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-2 text-pw-muted">{c.dept.name}</td>
                          <td className="px-2 py-2 tabular-nums">
                            ≈ {usd(projectedMonthlyCost(c.agent, price))}/mo <EstimateTag />
                          </td>
                          <td className="px-2 py-2 text-right">
                            {pendingAct.has(c.agent.id) ? (
                              <Tag tone="amber">Awaiting approval</Tag>
                            ) : full ? (
                              <span className="text-[11px] text-pw-muted" title="Unlock more slots with verified revenue">No free slot</span>
                            ) : (
                              <ActionButton action="request_activation" input={{ id: c.agent.id }} variant="primary" className="!py-1 text-[12px]">Request activation</ActionButton>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-2 text-[11px] text-pw-muted">Projected cost = daily token budget × 35% utilization × 30 days at ${price}/M tokens. Estimates, not charges — real spend is capped by the daily API limit.</p>
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Create a custom agent">
          <CustomAgentForm tools={tools} />
        </Panel>
        <Panel title="Request a permission change">
          <p className="mb-3 text-[12px] text-pw-muted">Tools, per-task cost limits and token budgets are protected fields. Changes are queued as an approval and only apply once you approve them.</p>
          <PermissionChangeForm tools={tools} agents={cards.map((c) => ({ id: c.agent.id, name: c.agent.name, tools: c.agent.tools, costLimitUsd: c.agent.budget.costLimitUsd, dailyTokenBudget: c.agent.budget.dailyTokenBudget }))} />
        </Panel>
      </div>
    </div>
  );
}
