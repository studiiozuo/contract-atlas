import Link from "next/link";
import { agentCards } from "@/lib/agents/runner";
import { WORKFLOW_STEPS } from "@/lib/agents/workflow";
import { db } from "@/lib/db";
import { getSettings, recentActivity, spend, paidCallsToday } from "@/lib/services";
import type { AgentErrorRow, AgentRun, AgentStatus, AgentTask, ApiUsage, Report } from "@/lib/types";
import { Badge, Card, Empty, fmtTime, Notice, PageHeader, Stat, Table, td, usd, type Tone } from "@/components/ui";
import { ActionButton, Disclosure, RecordForm } from "@/components/client";
import { Meter } from "@/components/charts";
import { Markdown } from "@/components/markdown";

const STATUS: Record<AgentStatus, [string, Tone]> = {
  active: ["Active", "green"], researching: ["Researching", "blue"], processing: ["Processing", "blue"], awaiting_approval: ["Awaiting approval", "amber"],
  completed: ["Completed", "slate"], paused: ["Paused", "orange"], error: ["Error", "red"], offline: ["Offline", "slate"],
};
const REQ: Record<string, string> = { search: "search provider (BRAVE_API_KEY or ANTHROPIC_API_KEY)", ai: "ANTHROPIC_API_KEY", youtube: "YOUTUBE_API_KEY" };

export default async function AgentsPage() {
  const [cards, settings, act, monthSpend, calls, tasks, runs, errors, usage, reports] = await Promise.all([
    agentCards(), getSettings(), recentActivity(40), spend(), paidCallsToday(), db.list<AgentTask>("agent_tasks"), db.list<AgentRun>("agent_runs"),
    db.list<AgentErrorRow>("agent_errors"), db.list<ApiUsage>("api_usage"), db.list<Report>("reports"),
  ]);
  const queue = tasks.filter((t) => t.status === "pending" || t.status === "running").sort((a, b) => a.runAfter.localeCompare(b.runAfter));
  const recentRuns = runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 25);
  const recentErrors = errors.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  const month = new Date().toISOString().slice(0, 7);
  const monthUsage = usage.filter((u) => u.at.startsWith(month));
  const byProvider = ["anthropic", "brave", "youtube", "resend", "web"].map((p) => ({ p, calls: monthUsage.filter((u) => u.provider === p && !u.cached).length, cached: monthUsage.filter((u) => u.provider === p && u.cached).length, cost: monthUsage.filter((u) => u.provider === p).reduce((s, u) => s + u.costUsd, 0) })).filter((x) => x.calls || x.cached);
  const exec = reports.filter((r) => r.kind === "executive").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  return (
    <>
      <PageHeader title="Agent Operations Center" sub="Fifteen agents with independent tasks, budgets, run limits, logs and KPIs. Paid work stops automatically at the budget limits below." />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title="Daily workflow" className="xl:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton url="/api/workflow" data={{ op: "run" }} tone="primary" confirm="Run the 13-step workflow now?">Run now</ActionButton>
            {settings.workflowApproved ? (
              <ActionButton url="/api/workflow" data={{ op: "revoke" }} tone="danger">Disable recurring schedule</ActionButton>
            ) : (
              <ActionButton url="/api/workflow" data={{ op: "approve" }} tone="green" confirm={`Approve the recurring daily workflow (${settings.workflowSchedule} UTC)? It makes paid API calls every day within your $${settings.monthlyBudgetUsd}/month budget.`}>Approve recurring schedule</ActionButton>
            )}
            <Badge tone={settings.workflowApproved ? "green" : "amber"}>{settings.workflowApproved ? `Recurring: approved (${settings.workflowSchedule} UTC)` : "Recurring: not approved — on-demand only"}</Badge>
          </div>
          <ol className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-[12.5px] sm:grid-cols-2">
            {WORKFLOW_STEPS.map((s, i) => <li key={i}>{s.label}</li>)}
          </ol>
          <p className="mt-2 text-[11.5px] text-muted">Daily targets — discovered {settings.dailyTargets.discovered}, qualified {settings.dailyTargets.qualified}, high-priority {settings.dailyTargets.highPriority}, concepts {settings.dailyTargets.concepts}, proposals {settings.dailyTargets.proposals}. Targets are goals, not guarantees. <Link href="/settings#workflow" className="underline">Change</Link></p>
        </Card>
        <Card title="Budget">
          <div className="space-y-3 text-[13px]">
            <div><div className="mb-1 flex justify-between"><span>This month</span><b className="num">{usd(monthSpend, 2)} / {usd(settings.monthlyBudgetUsd)}</b></div><Meter value={monthSpend} max={settings.monthlyBudgetUsd} /></div>
            <div><div className="mb-1 flex justify-between"><span>Paid calls today</span><b className="num">{calls} / {settings.dailyPaidCallLimit}</b></div><Meter value={calls} max={settings.dailyPaidCallLimit} /></div>
            {byProvider.length ? (
              <ul className="space-y-1 border-t border-line pt-2 text-[12.5px]">
                {byProvider.map((x) => <li key={x.p} className="flex justify-between"><span>{x.p}</span><span className="num">{x.calls} calls · {x.cached} cached · {usd(x.cost, 2)}</span></li>)}
              </ul>
            ) : <p className="text-[12px] text-muted">No metered usage this month.</p>}
          </div>
        </Card>
      </div>

      {monthSpend >= settings.monthlyBudgetUsd && <Notice tone="red">Monthly budget reached — paid agent tasks are suspended until next month or until you raise the budget in Settings.</Notice>}

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {cards.map((a) => {
          const [label, tone] = STATUS[a.status];
          return (
            <section key={a.def.id} className="rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,.04)]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] text-muted">Agent {a.def.number}</div>
                  <h3 className="text-[14.5px] font-semibold leading-tight">{a.def.name}</h3>
                </div>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <p className="mt-1.5 text-[12.5px] leading-snug text-muted">{a.def.role}</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
                <dt className="text-muted">Assignment</dt><dd className="truncate">{a.assignment}{a.pending > 1 ? ` (+${a.pending - 1})` : ""}</dd>
                <dt className="text-muted">Tasks completed</dt><dd className="num">{a.tasksCompleted}</dd>
                <dt className="text-muted">Records generated</dt><dd className="num">{a.recordsGenerated}</dd>
                <dt className="text-muted">Cost (month / total)</dt><dd className="num">{usd(a.costMonthUsd, 2)} / {usd(a.costUsd, 2)} <span className="text-muted">of {usd(a.config.monthlyBudgetUsd)}</span></dd>
                <dt className="text-muted">Errors</dt><dd className={`num ${a.errorCount ? "text-red-600" : ""}`}>{a.errorCount}</dd>
                <dt className="text-muted">Last execution</dt><dd>{a.lastRun ? `${fmtTime(a.lastRun.startedAt)} · ${a.lastRun.status}` : "Never"}</dd>
                <dt className="text-muted">Next scheduled</dt><dd>{a.nextScheduled ? fmtTime(a.nextScheduled) : "On demand"}</dd>
              </dl>
              {a.lastRun?.summary && <p className="mt-2 rounded-md bg-slate-50 px-2 py-1.5 text-[12px]">{a.lastRun.summary}</p>}
              {a.lastRun?.error && <p className="mt-2 rounded-md bg-red-50 px-2 py-1.5 text-[12px] text-red-700">{a.lastRun.error}</p>}
              {a.missing.length > 0 && <p className="mt-2 text-[12px] text-red-700">Offline — needs {a.missing.map((m) => REQ[m] ?? m).join(", ")}.</p>}
              {a.missing.length === 0 && a.enhancements.length > 0 && <p className="mt-2 text-[11.5px] text-muted">Running in basic mode; {a.enhancements.map((m) => REQ[m] ?? m).join(", ")} adds AI depth.</p>}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {a.def.tasks.map((t) => (
                  <ActionButton key={t.id} url={`/api/agents/${a.def.id}`} data={{ op: "start", task: t.id }} tone="primary" disabled={a.missing.length > 0 || a.config.paused} className="!px-2.5 !py-1 !text-[12px]">{a.def.tasks.length > 1 ? t.label : "Start"}</ActionButton>
                ))}
                {a.config.paused ? (
                  <ActionButton url={`/api/agents/${a.def.id}`} data={{ op: "resume" }} className="!px-2.5 !py-1 !text-[12px]">Resume</ActionButton>
                ) : (
                  <ActionButton url={`/api/agents/${a.def.id}`} data={{ op: "pause" }} className="!px-2.5 !py-1 !text-[12px]">Pause</ActionButton>
                )}
                <ActionButton url={`/api/agents/${a.def.id}`} data={{ op: "stop" }} tone="danger" className="!px-2.5 !py-1 !text-[12px]">Stop</ActionButton>
              </div>
              <div className="mt-2">
                <Disclosure label="Configure">
                  <RecordForm url={`/api/agents/${a.def.id}`} extra={{ op: "configure" }} resetOnDone={false} submit="Save" fields={[
                    { name: "monthlyBudgetUsd", label: "Monthly budget (USD)", type: "number", default: a.config.monthlyBudgetUsd },
                    { name: "dailyRunLimit", label: "Daily run limit", type: "number", default: a.config.dailyRunLimit },
                    { name: "batchSize", label: "Batch size", type: "number", default: a.config.batchSize },
                    { name: "schedule", label: "Own schedule (cron, UTC)", default: a.config.schedule ?? "", placeholder: "off", help: "Runs only after you approve the recurring workflow. Type “off” to clear." },
                  ]} />
                </Disclosure>
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title={`Task queue (${queue.length})`} dense action={<ActionButton url="/api/queue" className="!px-2 !py-0.5 !text-[12px]">Process queue now</ActionButton>}>
          {queue.length ? (
            <Table head={["Agent", "Task", "Status", "Attempts", "Run after", ""]}>
              {queue.map((t) => (
                <tr key={t.id}>
                  <td className={td}>{t.agentId}</td><td className={td}>{t.task}</td>
                  <td className={td}><Badge tone={t.status === "running" ? "blue" : "slate"}>{t.status}</Badge></td>
                  <td className={`${td} num`}>{t.attempts}/{t.maxAttempts}{t.lastError && <div className="max-w-[180px] truncate text-[11px] text-red-600" title={t.lastError}>{t.lastError}</div>}</td>
                  <td className={`${td} num text-[12px]`}>{fmtTime(t.runAfter)}</td>
                  <td className={td}>{t.status === "pending" && <ActionButton url={`/api/queue?id=${t.id}`} method="DELETE" tone="danger" className="!px-2 !py-0.5 !text-[12px]">Cancel</ActionButton>}</td>
                </tr>
              ))}
            </Table>
          ) : <div className="p-4"><Empty>Queue is empty.</Empty></div>}
        </Card>
        <Card title="Live activity feed" dense>
          {act.length ? (
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto text-[12.5px]">
              {act.map((x) => (
                <li key={x.id} className="flex gap-3 px-4 py-1.5">
                  <span className="num w-24 shrink-0 text-muted">{fmtTime(x.at)}</span>
                  <Badge>{x.kind}</Badge>
                  <span className="min-w-0 flex-1">{x.companyId ? <Link href={`/companies/${x.companyId}`} className="hover:underline">{x.message}</Link> : x.message}</span>
                </li>
              ))}
            </ul>
          ) : <div className="p-4"><Empty>No activity yet.</Empty></div>}
        </Card>
      </div>

      <Card title="Recent runs" className="mt-4" dense>
        {recentRuns.length ? (
          <ul className="divide-y divide-line text-[12.5px]">
            {recentRuns.map((r) => (
              <li key={r.id} className="px-4 py-2">
                <details>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                    <span className="num w-24 text-muted">{fmtTime(r.startedAt)}</span>
                    <b>{r.agentId}</b><span>{r.task}</span>
                    <Badge tone={r.status === "succeeded" ? "green" : r.status === "failed" ? "red" : r.status === "running" ? "blue" : "slate"}>{r.status}</Badge>
                    <span className="num text-muted">{r.recordsCreated} records · {usd(r.costUsd, 3)}</span>
                    <span className="min-w-0 flex-1 truncate text-muted">{r.summary ?? r.error ?? ""}</span>
                  </summary>
                  <ul className="mt-1.5 space-y-0.5 rounded-md bg-slate-50 p-2 font-mono text-[11.5px]">
                    {r.log.slice(-40).map((l, i) => <li key={i} className={l.level === "error" ? "text-red-700" : l.level === "warn" ? "text-amber-700" : ""}>{l.at.slice(11, 19)} {l.message}</li>)}
                    {!r.log.length && <li className="text-muted">No log lines.</li>}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        ) : <div className="p-4"><Empty>No runs yet.</Empty></div>}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Errors" dense>
          {recentErrors.length ? (
            <ul className="divide-y divide-line text-[12.5px]">{recentErrors.map((e) => <li key={e.id} className="px-4 py-2"><span className="num text-muted">{fmtTime(e.at)}</span> <b>{e.agentId}</b> <span className="text-red-700">{e.message}</span></li>)}</ul>
          ) : <div className="p-4"><Empty>No errors recorded.</Empty></div>}
        </Card>
        <Card title="Executive report" action={<ActionButton url="/api/agents/cio" data={{ op: "start", task: "executive_report", wait: true }} className="!px-2 !py-0.5 !text-[12px]">Generate</ActionButton>}>
          {exec ? <><div className="mb-2 text-[12px] text-muted">{exec.date} · {exec.generatedBy}</div><Markdown text={exec.markdown} /></> : <Empty>No executive report yet.</Empty>}
        </Card>
      </div>
    </>
  );
}
