import Link from "next/link";
import { ActionButton } from "@/components/pw/act";
import { PromptProposalForm } from "@/components/pw/b-training";
import { Empty, Kpi, PageTitle, Panel, SimTag, Tag, ago, cx, td, th } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { GUARDRAILS } from "@/lib/pw/roster";
import type { AgentTraining } from "@/lib/pw/types";
import { loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

const STATUS_TONE: Record<AgentTraining["status"], "muted" | "violet" | "cyan" | "emerald" | "amber" | "red"> = {
  proposed: "cyan", testing: "amber", approved: "emerald", deployed: "emerald", rejected: "red",
};

export default async function TrainingPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const name = (id: string | null | undefined) => w.agents.find((a) => a.id === id)?.name ?? id ?? "—";
  const byDate = <X extends { at: string }>(xs: X[]) => [...xs].sort((a, b) => b.at.localeCompare(a.at));
  const improvements = byDate(w.training.filter((t) => t.kind === "improvement"));
  const revisions = byDate(w.training.filter((t) => t.kind === "prompt_version" || t.kind === "evaluation"));
  const memories = byDate(w.memories);
  const pendingDeploy = new Set(w.approvals.filter((a) => a.kind === "prompt_deployment" && a.status === "pending").map((a) => a.entityId));
  const taskById = new Map(w.tasks.map((t) => [t.id, t]));
  const projById = new Map(w.projects.map((p) => [p.id, p]));
  const approvedTaskIds = new Set(w.tasks.filter((t) => t.status === "approved").map((t) => t.id));
  const templates = w.deliverables.filter((d) => d.taskId && approvedTaskIds.has(d.taskId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
  const reviewByTask = new Map(w.reviews.map((r) => [r.taskId, r]));
  const dataset = w.tasks.filter((t) => reviewByTask.has(t.id)).sort((a, b) => (b.finishedAt ?? b.createdAt).localeCompare(a.finishedAt ?? a.createdAt)).slice(0, 15);
  const prompts = w.agents.map((a) => ({ id: a.id, name: a.name, version: a.promptVersion, prompt: a.systemPrompt }));

  return (
    <div className="space-y-5">
      <PageTitle
        kicker="Agent Training"
        title="Supervised improvement loop"
        sub="Agents learn from QA failures and approved work. Prompt changes are drafted here, evaluated against recent real tasks, and only deployed after you approve them in the Approval Center. Prompts can never change security rules, permissions, tools or financial limits."
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Recommendations" value={improvements.filter((t) => t.status === "proposed").length} sub={`${improvements.length} total`} tone="cyan" />
        <Kpi label="Prompt drafts" value={revisions.filter((t) => t.status === "proposed").length} sub={`${revisions.filter((t) => t.status === "testing").length} awaiting approval`} tone="amber" />
        <Kpi label="Lessons in memory" value={memories.length} tone="violet" />
        <Kpi label="Evaluation set" value={dataset.length} sub="recent reviewed tasks" tone="emerald" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Improvement recommendations">
          {improvements.length === 0 ? <Empty title="No recommendations">They appear automatically when a task fails quality review.</Empty> : (
            <ul className="space-y-2">
              {improvements.slice(0, 15).map((t) => (
                <li key={t.id} className="rounded-lg border border-pw-line bg-pw-panel2/50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-medium">{t.title}</span>
                    <Tag tone={STATUS_TONE[t.status]}>{t.status}</Tag>
                  </div>
                  <div className="mt-1 text-[11.5px] text-pw-muted">
                    <Link href={`/workforce/agents/${t.agentId}`} className="text-pw-violet-hi hover:underline">{name(t.agentId)}</Link> · {ago(t.at)}
                    {t.sourceTaskId && taskById.get(t.sourceTaskId) && <> · from “{taskById.get(t.sourceTaskId)!.title}”</>}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] text-pw-fg/85">{t.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Agent memory">
          {memories.length === 0 ? <Empty title="No lessons recorded yet">Lessons, client preferences and templates are stored as agents complete reviewed work.</Empty> : (
            <ul className="max-h-[420px] space-y-2 overflow-y-auto">
              {memories.slice(0, 30).map((m) => (
                <li key={m.id} className="text-[12px]">
                  <div className="flex items-center gap-2 text-pw-muted"><Tag>{m.kind.replace("_", " ")}</Tag><Link href={`/workforce/agents/${m.agentId}`} className="hover:text-pw-fg">{name(m.agentId)}</Link> · {ago(m.at)}</div>
                  <p className="mt-0.5 text-pw-fg/85">{m.content}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Prompt versioning">
          <PromptProposalForm agents={prompts} guardrails={GUARDRAILS} />
        </Panel>
        <Panel title="What prompts can and can't change">
          <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-pw-fg/85">
            <li>Prompts shape tone, approach and checklists for an agent&apos;s own drafts.</li>
            <li>The guardrail block below must stay word-for-word; drafts without it are rejected.</li>
            <li>Drafts that try to ignore rules, bypass approvals, or raise budgets, permissions or tools are rejected automatically.</li>
            <li>Tools, budgets and permissions are protected fields — change them through a permission request on the Agent Workforce page.</li>
            <li>Evaluation reruns the draft on the agent&apos;s three most recent tasks and scores it with the automated QA checks, then queues a deployment approval.</li>
          </ul>
          <div className="mt-3 text-[11px] uppercase tracking-wider text-pw-muted">Guardrail block</div>
          <pre tabIndex={0} className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded-lg border border-pw-line bg-pw-bg/60 p-3 font-mono text-[11px] text-pw-fg/80">{GUARDRAILS.trim()}</pre>
        </Panel>
      </div>

      <Panel title="Prompt revisions" pad={false}>
        {revisions.length === 0 ? <div className="p-4"><Empty title="No prompt revisions yet">Draft one above.</Empty></div> : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
            <table className="w-full min-w-[640px] text-[12.5px]">
              <thead className="border-b border-pw-line"><tr><th className={th}>Revision</th><th className={th}>Agent</th><th className={th}>Status</th><th className={th}>Eval</th><th className={th}>When</th><th className={th} /></tr></thead>
              <tbody>
                {revisions.map((t) => (
                  <tr key={t.id} className="border-b border-pw-line/50">
                    <td className={td}>{t.title}</td>
                    <td className={td}><Link href={`/workforce/agents/${t.agentId}`} className="hover:text-pw-violet-hi">{name(t.agentId)}</Link></td>
                    <td className={td}><Tag tone={STATUS_TONE[t.status]}>{t.status}</Tag></td>
                    <td className={cx(td, "tabular-nums")}>{t.evalScore ?? "—"}{t.evalScore !== undefined && w.env === "demo" && <> <SimTag /></>}</td>
                    <td className={cx(td, "text-pw-muted")}>{ago(t.at)}</td>
                    <td className={cx(td, "text-right")}>
                      {t.status === "proposed" && t.proposedPrompt ? (
                        <ActionButton action="test_prompt" input={{ id: t.id }} variant="primary" className="!py-1 text-[12px]">Run supervised evaluation</ActionButton>
                      ) : pendingDeploy.has(t.id) ? (
                        <Link href="/workforce/approvals" className="text-[12px] text-pw-amber hover:underline">Awaiting deployment approval →</Link>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Approved templates">
          <p className="mb-2 text-[11.5px] text-pw-muted">Deliverables from approved tasks, reusable as references for similar work.</p>
          {templates.length === 0 ? <Empty title="No approved deliverables yet" /> : (
            <ul className="space-y-2">
              {templates.map((d) => (
                <li key={d.id} className="rounded-lg border border-pw-line bg-pw-panel2/50 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                    <span className="font-medium">{d.title}</span>
                    <span className="flex gap-1"><Tag>{d.kind}</Tag>{d.simulated && <SimTag />}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-pw-muted">{projById.get(d.projectId)?.title ?? d.projectId} · {name(taskById.get(d.taskId!)?.agentId)} · v{d.version}</div>
                  <p className="mt-1 line-clamp-2 text-[11.5px] text-pw-fg/75">{d.content.slice(0, 240)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Evaluation dataset" pad={false}>
          {dataset.length === 0 ? <div className="p-4"><Empty title="No reviewed tasks yet" /></div> : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
              <table className="w-full min-w-[520px] text-[12px]">
                <thead className="border-b border-pw-line"><tr><th className={th}>Task</th><th className={th}>Requirements</th><th className={th}>QA</th></tr></thead>
                <tbody>
                  {dataset.map((t) => {
                    const r = reviewByTask.get(t.id)!;
                    const reqs = projById.get(t.projectId)?.requirements ?? [];
                    return (
                      <tr key={t.id} className="border-b border-pw-line/50">
                        <td className={td}>
                          <div>{t.title}</div>
                          <div className="text-[11px] text-pw-muted">{t.kind} · {name(t.agentId)}</div>
                        </td>
                        <td className={cx(td, "text-[11px] text-pw-muted")}>{reqs.slice(0, 3).join(" · ")}{reqs.length > 3 && ` · +${reqs.length - 3}`}</td>
                        <td className={cx(td, "tabular-nums", r.passed ? "text-pw-emerald" : "text-pw-red")}>{r.score}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
