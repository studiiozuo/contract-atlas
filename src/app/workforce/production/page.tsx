import Link from "next/link";
import { ActionButton } from "@/components/pw/act";
import { Kpi, PageTitle, Panel, SimTag, Tag, ago, cx, td, th, type PwTone } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { loadWorkspace } from "@/lib/pw/views";
import type { TaskExecutionLog, TaskStatus } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

const COLUMNS: { status: TaskStatus; label: string; tone: PwTone }[] = [
  { status: "pending", label: "Pending", tone: "muted" },
  { status: "queued", label: "Queued", tone: "cyan" },
  { status: "running", label: "Running", tone: "violet" },
  { status: "awaiting_qa", label: "Awaiting QA", tone: "cyan" },
  { status: "approved", label: "Approved", tone: "emerald" },
  { status: "rejected", label: "Rejected", tone: "red" },
  { status: "failed", label: "Failed", tone: "red" },
  { status: "blocked", label: "Blocked", tone: "amber" },
];
const JOB_TONE: Record<string, PwTone> = { queued: "cyan", leased: "violet", succeeded: "emerald", dead: "red", failed: "red" };

export default async function ProductionPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const [logs, deps] = await Promise.all([store.list<TaskExecutionLog>("task_execution_logs"), store.list<{ id: string; taskId: string; dependsOn: string }>("task_dependencies")]);
  const projectTitle = (id: string) => w.projects.find((p) => p.id === id)?.title ?? id;
  const taskTitle = (id: string) => w.tasks.find((t) => t.id === id)?.title ?? id;
  const jobs = [...w.jobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const now = new Date().toISOString();
  const messages = w.events.filter((e) => e.type === "collaborating" || e.type === "message").sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
  const handoffs = deps.map((d) => {
    const from = w.tasks.find((t) => t.id === d.dependsOn);
    const to = w.tasks.find((t) => t.id === d.taskId);
    return from && to ? { id: d.id, from, to } : null;
  }).filter((x) => x !== null).slice(0, 30);

  return (
    <div className="space-y-4">
      <PageTitle
        kicker="Production Pipeline"
        title="Task execution"
        sub="Tasks run through a durable queue: each job has an idempotency key, an attempt counter and a lease. A worker that dies mid-task leaves a lease that expires; the job is then resumed. Approved tasks are never executed twice."
        actions={<ActionButton action="run_queue" input={{ max: 10 }} variant="primary">Run queue now</ActionButton>}
      />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Kpi label="Queued jobs" value={w.jobs.filter((j) => j.status === "queued").length} tone="cyan" />
        <Kpi label="Leased (running)" value={w.jobs.filter((j) => j.status === "leased").length} tone="violet" />
        <Kpi label="Succeeded" value={w.jobs.filter((j) => j.status === "succeeded").length} tone="emerald" />
        <Kpi label="Dead-lettered" value={w.jobs.filter((j) => j.status === "dead").length} tone={w.jobs.some((j) => j.status === "dead") ? "red" : "fg"} />
      </div>

      <Panel title="Task board" pad={false}>
        <div className="flex gap-3 overflow-x-auto p-3">
          {COLUMNS.map((c) => {
            const items = w.tasks.filter((t) => t.status === c.status);
            return (
              <div key={c.status} className="w-60 shrink-0 rounded-lg border border-pw-line bg-pw-panel2/40">
                <div className="flex items-center justify-between border-b border-pw-line px-2.5 py-1.5"><Tag tone={c.tone}>{c.label}</Tag><span className="text-[11px] tabular-nums text-pw-muted">{items.length}</span></div>
                <div className="max-h-96 space-y-1.5 overflow-y-auto p-2">
                  {items.length === 0 && <div className="py-3 text-center text-[11px] text-pw-muted">—</div>}
                  {items.map((t) => (
                    <Link key={t.id} href={`/workforce/projects?id=${t.projectId}`} className="block rounded-md border border-pw-line bg-pw-panel p-2 hover:border-pw-violet/50">
                      <div className="text-[12px] font-medium leading-snug">{t.title}</div>
                      <div className="mt-0.5 truncate text-[10.5px] text-pw-muted">{projectTitle(t.projectId)}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px]"><span className="font-mono text-pw-violet-hi">{t.agentId ?? "unassigned"}</span><span className="text-pw-muted">· {t.kind} · try {t.attempts}/{t.maxAttempts}</span>{t.outputSimulated && <SimTag />}</div>
                      {t.error && <div className="mt-1 line-clamp-2 text-[10.5px] text-pw-amber">{t.error}</div>}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="Durable queue" pad={false} id="queue">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
          <table className="w-full min-w-[760px] text-[12px]">
            <thead><tr className="border-b border-pw-line"><th className={th}>Job</th><th className={th}>Status</th><th className={th}>Attempts</th><th className={th}>Idempotency key</th><th className={th}>Lease / next run</th><th className={th}>Last error</th></tr></thead>
            <tbody className="divide-y divide-pw-line">
              {jobs.slice(0, 40).map((j) => (
                <tr key={j.id}>
                  <td className={td}><div className="font-medium">{j.type.replace(/_/g, " ")}</div><div className="text-[10.5px] text-pw-muted">{j.payload.taskId ? taskTitle(j.payload.taskId) : Object.values(j.payload).join(", ")}</div></td>
                  <td className={td}><Tag tone={JOB_TONE[j.status] ?? "muted"}>{j.status}</Tag>{j.status === "leased" && j.leaseUntil && j.leaseUntil < now && <Tag tone="amber">lease expired — resumable</Tag>}</td>
                  <td className={cx(td, "tabular-nums")}>{j.attempts}/{j.maxAttempts}</td>
                  <td className={cx(td, "max-w-[220px] truncate font-mono text-[10.5px] text-pw-muted")}>{j.idempotencyKey}</td>
                  <td className={cx(td, "text-pw-muted")}>{j.status === "leased" ? `lease until ${j.leaseUntil ? new Date(j.leaseUntil).toLocaleTimeString() : "—"}` : j.status === "queued" ? `run after ${new Date(j.runAfter).toLocaleTimeString()}` : ago(j.finishedAt ?? j.createdAt)}</td>
                  <td className={cx(td, "max-w-[260px] text-pw-red")}>{j.lastError ?? ""}</td>
                </tr>
              ))}
              {jobs.length === 0 && <tr><td className={cx(td, "text-pw-muted")} colSpan={6}>Queue is empty.</td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Structured agent messages">
          <p className="mb-2 text-[11.5px] text-pw-muted">Agents exchange work only through task dependencies: an approved output becomes a structured input to the dependent task.</p>
          <div className="mb-3 space-y-1.5">
            {handoffs.length === 0 && <div className="text-[12px] text-pw-muted">No hand-offs yet.</div>}
            {handoffs.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center gap-1.5 rounded-md border border-pw-line px-2 py-1.5 text-[11.5px]">
                <span className="font-mono text-pw-violet-hi">{h.from.agentId}</span><span className="text-pw-muted">“{h.from.title}”</span><span className="text-pw-cyan">→</span><span className="font-mono text-pw-violet-hi">{h.to.agentId}</span><span className="text-pw-muted">“{h.to.title}”</span>
                <Tag tone={h.from.status === "approved" ? "emerald" : "muted"}>{h.from.status === "approved" ? "delivered" : "waiting"}</Tag>
              </div>
            ))}
          </div>
          <ul className="divide-y divide-pw-line">
            {messages.map((e) => (
              <li key={e.id} className="flex items-center gap-2 py-1.5 text-[12px]"><span className="w-16 shrink-0 font-mono text-[11px] text-pw-violet-hi">{e.agentId}</span><span className="min-w-0 flex-1 truncate">{e.message}</span>{e.simulated && <SimTag />}<span className="text-[10.5px] text-pw-muted">{ago(e.at)}</span></li>
            ))}
          </ul>
        </Panel>
        <Panel title="Execution logs">
          <ul className="max-h-[480px] divide-y divide-pw-line overflow-y-auto" tabIndex={0} aria-label="Production steps">
            {[...logs].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map((l) => (
              <li key={l.id} className="py-1.5 text-[11.5px]">
                <div className="flex items-center gap-2"><Tag tone={l.level === "error" ? "red" : l.level === "warn" ? "amber" : "muted"}>{l.level}</Tag><span className="font-mono text-pw-violet-hi">{l.agentId}</span><span className="text-pw-muted">attempt {l.attempt} · {ago(l.at)}</span></div>
                <div className="mt-0.5">{taskTitle(l.taskId)}: {l.message}</div>
              </li>
            ))}
            {logs.length === 0 && <li className="py-2 text-[12px] text-pw-muted">No execution logs yet.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
