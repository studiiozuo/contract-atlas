import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/pw/act";
import { AgentAvatar, STATE_LABEL, STATE_TONE } from "@/components/pw/avatar";
import { PermissionChangeForm, type ToolOpt } from "@/components/pw/b-agent-forms";
import { Bar, Empty, Kpi, PageTitle, Panel, SimTag, Tag, ago, cx, pct, td, th, usd } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { BADGES, levelInfo } from "@/lib/pw/progression";
import { TOOL_REGISTRY } from "@/lib/pw/roster";
import type { TaskExecutionLog } from "@/lib/pw/types";
import { agentCards, loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, "muted" | "violet" | "cyan" | "emerald" | "amber" | "red"> = {
  approved: "emerald", running: "violet", queued: "cyan", pending: "muted", awaiting_qa: "amber", blocked: "amber", failed: "red", rejected: "red", cancelled: "muted",
};

/** Single-series column chart of daily counts (one hue, labelled values, no legend). */
function DayColumns({ data }: { data: { day: string; approved: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.approved));
  const W = 560, H = 150, pad = 18, bw = (W - 8) / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H + pad}`} className="h-auto w-full" role="img" aria-label="Approved tasks per day, last 14 days">
      <line x1="0" x2={W} y1={H} y2={H} stroke="#24243a" />
      {data.map((d, i) => {
        const h = (d.approved / max) * (H - 22);
        const x = 4 + i * bw;
        return (
          <g key={d.day}>
            <title>{`${d.day}: ${d.approved} approved`}</title>
            {d.approved > 0 && <rect x={x + bw * 0.18} y={H - h} width={bw * 0.64} height={h} rx="3" fill="#8b5cf6" />}
            {d.approved > 0 && <text x={x + bw / 2} y={H - h - 5} textAnchor="middle" fontSize="11" fill="#ececf5">{d.approved}</text>}
            {i % 2 === 1 && <text x={x + bw / 2} y={H + 13} textAnchor="middle" fontSize="10" fill="#8b8ba7">{d.day.slice(5)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export default async function AgentProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const c = agentCards(w).find((x) => x.agent.id === decodeURIComponent(id));
  if (!c) notFound();
  const a = c.agent;
  const supervisor = a.supervisorId ? w.agents.find((x) => x.id === a.supervisorId) : null;
  const reports = w.agents.filter((x) => x.supervisorId === a.id);
  const tasks = w.tasks.filter((t) => t.agentId === a.id).sort((x, y) => (y.finishedAt ?? y.createdAt).localeCompare(x.finishedAt ?? x.createdAt));
  const logs = (await store.list<TaskExecutionLog>("task_execution_logs")).filter((l) => l.agentId === a.id).sort((x, y) => y.at.localeCompare(x.at)).slice(0, 40);
  const memories = w.memories.filter((m) => m.agentId === a.id).sort((x, y) => y.at.localeCompare(x.at));
  const xp = w.ledger.filter((t) => t.agentId === a.id).sort((x, y) => y.at.localeCompare(x.at));
  const promos = w.promotions.filter((p) => p.agentId === a.id).sort((x, y) => y.at.localeCompare(x.at));
  const badges = w.achievements.filter((b) => b.agentId === a.id);
  const prompts = w.training.filter((t) => t.agentId === a.id && t.kind === "prompt_version").sort((x, y) => y.at.localeCompare(x.at));
  const reviews = new Map(w.reviews.map((r) => [r.taskId, r]));
  const proj = new Map(w.projects.map((p) => [p.id, p]));
  const tools: ToolOpt[] = Object.entries(TOOL_REGISTRY).map(([tid, t]) => ({ id: tid, ...t }));

  // Approved tasks per day, last 14 days (one series, one hue).
  const days: { day: string; approved: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = d.toISOString().slice(0, 10);
    days.push({ day: key, approved: tasks.filter((t) => t.status === "approved" && (t.finishedAt ?? "").slice(0, 10) === key).length });
  }
  const anyApproved = days.some((d) => d.approved > 0);
  const toNext = c.nextLevelTasks ? Math.min(1, (c.approved - levelInfo(a.level).approvedTasks) / Math.max(1, c.nextLevelTasks - levelInfo(a.level).approvedTasks)) : 1;

  return (
    <div className="space-y-5">
      <div className="text-[12px]"><Link href="/workforce/agents" className="text-pw-muted hover:text-pw-fg">← Agent Workforce</Link></div>
      <div className="flex flex-wrap items-start gap-4">
        <AgentAvatar seed={a.avatarSeed} color={c.dept.color} state={a.enabled ? c.state : "offline"} size={84} title={a.name} />
        <div className="min-w-0 flex-1">
          <PageTitle
            kicker={`${a.id} · ${c.dept.name}`}
            title={`${a.name} — ${a.title}`}
            sub={a.responsibilities.join(" · ")}
            actions={
              a.enabled ? (
                <ActionButton action="pause_agent" input={{ id: a.id, paused: !a.paused }} variant={a.paused ? "success" : "ghost"}>{a.paused ? "Resume agent" : "Pause agent"}</ActionButton>
              ) : (
                <Link href="/workforce/agents#recruit" className="text-[12.5px] text-pw-violet-hi hover:underline">Template — activate in Recruitment Center →</Link>
              )
            }
          />
          <div className="-mt-3 flex flex-wrap gap-1.5">
            <Tag tone={STATE_TONE[c.state]}>{STATE_LABEL[c.state]}</Tag>
            {c.stateSimulated && <SimTag />}
            <Tag tone="violet">L{a.level} · {c.rank}</Tag>
            <Tag>{c.workstation}</Tag>
            {a.core && <Tag>Core agent</Tag>}
            {a.custom && <Tag tone="cyan">Custom</Tag>}
            {supervisor && <Tag>Reports to <Link href={`/workforce/agents/${supervisor.id}`} className="ml-1 underline">{supervisor.name}</Link></Tag>}
            {reports.length > 0 && <Tag>Supervises {reports.length}</Tag>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="XP" value={c.xp} sub={c.nextPromotion} tone="violet" />
        <Kpi label="Approved" value={`${c.approved}/${c.assigned}`} sub={`${c.failed} failed · ${c.revisions} revisions`} tone="emerald" />
        <Kpi label="Quality" value={c.quality === null ? "—" : Math.round(c.quality)} sub={`Acceptance ${pct(c.acceptance)}`} />
        <Kpi label="Revenue (attr.)" value={usd(c.revenue)} sub="verified collected only" tone="emerald" />
        <Kpi label="API cost" value={usd(c.apiCost)} sub="real calls only" tone="amber" />
        <Kpi label="Net profit" value={usd(c.profit)} tone={c.profit < 0 ? "red" : "fg"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4">
          <Panel title="Approved tasks — last 14 days">
            {anyApproved ? <DayColumns data={days} /> : <Empty title="No approved tasks in the last 14 days" />}
          </Panel>

          <Panel title={`Task history (${tasks.length})`} pad={false}>
            {tasks.length === 0 ? (
              <div className="p-4"><Empty title="No tasks assigned yet" /></div>
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
                <table className="w-full min-w-[620px] text-[12.5px]">
                  <thead className="border-b border-pw-line"><tr><th className={th}>Task</th><th className={th}>Project</th><th className={th}>Status</th><th className={th}>QA</th><th className={th}>Attempts</th><th className={th}>When</th></tr></thead>
                  <tbody>
                    {tasks.slice(0, 30).map((t) => {
                      const r = reviews.get(t.id);
                      return (
                        <tr key={t.id} className="border-b border-pw-line/50">
                          <td className={td}>
                            <div>{t.title}</div>
                            <div className="text-[11px] text-pw-muted">{t.kind}{t.outputSimulated && " · "}{t.outputSimulated && <span className="text-pw-amber">simulated output</span>}</div>
                          </td>
                          <td className={cx(td, "text-pw-muted")}>{proj.get(t.projectId)?.title ?? t.projectId}</td>
                          <td className={td}><Tag tone={STATUS_TONE[t.status] ?? "muted"}>{t.status.replace(/_/g, " ")}</Tag></td>
                          <td className={cx(td, "tabular-nums")}>{r ? <span className={r.passed ? "text-pw-emerald" : "text-pw-red"}>{r.score}</span> : "—"}</td>
                          <td className={cx(td, "tabular-nums")}>{t.attempts}/{t.maxAttempts}</td>
                          <td className={cx(td, "text-pw-muted")}>{ago(t.finishedAt ?? t.startedAt ?? t.createdAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Execution logs">
            {logs.length === 0 ? <Empty title="No execution logs" /> : (
              <ul className="max-h-80 space-y-1 overflow-y-auto font-mono text-[11.5px]">
                {logs.map((l) => (
                  <li key={l.id} className="flex gap-2">
                    <span className="shrink-0 text-pw-muted">{l.at.slice(5, 16).replace("T", " ")}</span>
                    <span className={cx("shrink-0 uppercase", l.level === "error" ? "text-pw-red" : l.level === "warn" ? "text-pw-amber" : "text-pw-cyan")}>{l.level}</span>
                    <span className="min-w-0 break-words text-pw-fg/85">#{l.attempt} {l.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={`System prompt · v${a.promptVersion}`} action={<Link href="/workforce/training" className="text-[12px] text-pw-violet-hi hover:underline">Propose revision →</Link>}>
            <p className="mb-2 text-[11.5px] text-pw-muted">Read-only. Revisions go through supervised evaluation and approval in Agent Training; the guardrail block can never be removed.</p>
            <pre tabIndex={0} className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-pw-line bg-pw-bg/60 p-3 text-[11.5px] leading-relaxed text-pw-fg/85">{a.systemPrompt}</pre>
            {prompts.length > 0 && (
              <ul className="mt-3 space-y-1 text-[12px]">
                {prompts.map((p) => <li key={p.id} className="flex justify-between gap-2"><span>{p.title}</span><span className="text-pw-muted">{p.status}{p.evalScore !== undefined && ` · eval ${p.evalScore}`} · {ago(p.at)}</span></li>)}
              </ul>
            )}
          </Panel>
        </div>

        <aside className="min-w-0 space-y-4">
          <Panel title="Career">
            <div className="mb-1 flex justify-between text-[11.5px] text-pw-muted"><span>L{a.level} {c.rank}</span><span>{c.nextLevelTasks ? `L${a.level + 1} at ${c.nextLevelTasks} approved` : "Max"}</span></div>
            <Bar value={toNext} />
            <p className="mt-2 text-[11.5px] text-pw-muted">{c.nextPromotion}. Rank is recognition only and never changes permissions or budgets.</p>
            <div className="mt-3 space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-pw-muted">Promotions</div>
              {promos.length === 0 ? <p className="text-[12px] text-pw-muted">None yet.</p> : promos.map((p) => <div key={p.id} className="flex justify-between text-[12px]"><span>L{p.fromLevel} → L{p.toLevel} {p.rank}</span><span className="text-pw-muted">{ago(p.at)}</span></div>)}
            </div>
            <div className="mt-3 space-y-1">
              <div className="text-[11px] uppercase tracking-wider text-pw-muted">Badges</div>
              {badges.length === 0 ? <p className="text-[12px] text-pw-muted">None yet.</p> : <div className="flex flex-wrap gap-1">{badges.map((b) => <Tag key={b.id} tone="emerald" title={BADGES[b.badge]?.description}>{BADGES[b.badge]?.label ?? b.badge}</Tag>)}</div>}
            </div>
          </Panel>

          <Panel title="XP ledger">
            {xp.length === 0 ? <p className="text-[12px] text-pw-muted">No XP awarded yet. XP is granted once per verified event.</p> : (
              <ul className="max-h-64 space-y-1 overflow-y-auto text-[12px]">
                {xp.map((t) => <li key={t.id} className="flex justify-between gap-2"><span className="truncate">{t.reason.replace(/_/g, " ")}</span><span className={cx("tabular-nums", t.amount < 0 ? "text-pw-red" : "text-pw-emerald")}>{t.amount > 0 ? "+" : ""}{t.amount}</span></li>)}
              </ul>
            )}
          </Panel>

          <Panel title="Tools & permissions">
            <ul className="space-y-1.5 text-[12px]">
              {a.tools.map((t) => (
                <li key={t} className="flex items-start justify-between gap-2">
                  <span title={TOOL_REGISTRY[t]?.description}>{TOOL_REGISTRY[t]?.label ?? t}</span>
                  {TOOL_REGISTRY[t]?.external ? <Tag tone="amber">External · approval</Tag> : <Tag>Internal</Tag>}
                </li>
              ))}
            </ul>
            <div className="mt-3 text-[11px] uppercase tracking-wider text-pw-muted">Role permissions</div>
            <div className="mt-1 flex flex-wrap gap-1">{a.permissions.length ? a.permissions.map((p) => <Tag key={p}>{p}</Tag>) : <span className="text-[12px] text-pw-muted">None beyond tools</span>}</div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
              <div><div className="text-pw-muted">Daily tokens</div><div className="tabular-nums">{a.budget.dailyTokenBudget.toLocaleString()}</div></div>
              <div><div className="text-pw-muted">Cost limit / task</div><div className="tabular-nums">{usd(a.budget.costLimitUsd)}</div></div>
              <div><div className="text-pw-muted">Timeout</div><div className="tabular-nums">{a.budget.timeoutSec}s</div></div>
              <div><div className="text-pw-muted">Max retries</div><div className="tabular-nums">{a.budget.maxRetries}</div></div>
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer text-[12px] text-pw-violet-hi">Request a change…</summary>
              <div className="mt-2">
                <PermissionChangeForm tools={tools} initialId={a.id} agents={[{ id: a.id, name: a.name, tools: a.tools, costLimitUsd: a.budget.costLimitUsd, dailyTokenBudget: a.budget.dailyTokenBudget }]} />
              </div>
            </details>
          </Panel>

          <Panel title="Memory">
            {memories.length === 0 ? <p className="text-[12px] text-pw-muted">No lessons recorded yet.</p> : (
              <ul className="space-y-2 text-[12px]">
                {memories.slice(0, 12).map((m) => <li key={m.id}><Tag>{m.kind.replace("_", " ")}</Tag> <span className="text-pw-fg/85">{m.content}</span></li>)}
              </ul>
            )}
          </Panel>

          <Panel title="Skills">
            <div className="flex flex-wrap gap-1">{a.skills.map((s) => <Tag key={s} tone="cyan">{s}</Tag>)}{a.categories.map((s) => <Tag key={s}>{s.replace(/_/g, " ")}</Tag>)}</div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
