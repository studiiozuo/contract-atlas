import Link from "next/link";
import { ActionButton } from "@/components/pw/act";
import { ParamSelect, PaymentForm, ReviewForm } from "@/components/pw/c-forms";
import { Empty, EstimateTag, PageTitle, Panel, SimTag, Tag, ago, cx, td, th, usd, type PwTone } from "@/components/pw/ui";
import { isCollected } from "@/lib/pw/finance";
import { currentStore } from "@/lib/pw/ops";
import { PRODUCTION_STEPS } from "@/lib/pw/pipeline";
import { loadWorkspace } from "@/lib/pw/views";
import type { ProjectStage, TaskStatus } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

const STAGE_TONE: Partial<Record<ProjectStage, PwTone>> = { paid: "emerald", delivered: "emerald", delivery_approval: "amber", blocked: "red", cancelled: "red", in_production: "violet", revision: "amber", authorization: "amber" };
const TASK_TONE: Partial<Record<TaskStatus, PwTone>> = { approved: "emerald", running: "violet", queued: "cyan", awaiting_qa: "cyan", failed: "red", rejected: "red", blocked: "amber" };
const STAGES: ProjectStage[] = ["received", "requirements", "authorization", "estimating", "planning", "in_production", "quality_review", "revision", "compiling", "documentation", "delivery_approval", "delivered", "paid", "blocked", "cancelled"];
/** Index of the furthest production step implied by a stage. */
const STAGE_STEP: Record<ProjectStage, number> = { received: 1, requirements: 2, authorization: 3, estimating: 4, planning: 7, in_production: 9, quality_review: 10, revision: 11, compiling: 12, documentation: 13, delivery_approval: 14, delivered: 14, paid: 16, blocked: 0, cancelled: 0 };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const deps = await store.list<{ taskId: string; dependsOn: string }>("task_dependencies");
  let list = [...w.projects].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (sp.stage) list = list.filter((p) => p.stage === sp.stage);
  if (sp.marketplace) list = list.filter((p) => p.marketplace === sp.marketplace);
  const sel = w.projects.find((p) => p.id === sp.id) ?? (sp.id ? undefined : list[0]);

  return (
    <div className="space-y-4">
      <PageTitle kicker="Project Management" title="Projects" sub="Every confirmed order runs through the 16-step production engine. Timelines below come from recorded backend events only." />
      <div className="flex flex-wrap gap-3">
        <ParamSelect name="stage" label="Stage" value={sp.stage ?? ""} options={[["", "All"], ...STAGES.map((s) => [s, s.replace(/_/g, " ")] as [string, string])]} />
        <ParamSelect name="marketplace" label="Marketplace" value={sp.marketplace ?? ""} options={[["", "All"], ["fiverr", "Fiverr"], ["upwork", "Upwork"], ["pixelspun", "PixelSpun.com"], ["direct", "Direct"]]} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
        <Panel title={`Projects (${list.length})`} pad={false}>
          {list.length === 0 ? <div className="p-4"><Empty title="No projects">Projects are created when a contract is accepted or a paid order arrives.</Empty></div> : (
            <ul className="max-h-[70vh] divide-y divide-pw-line overflow-y-auto">
              {list.map((p) => (
                <li key={p.id}>
                  <Link href={`?id=${p.id}${sp.stage ? `&stage=${sp.stage}` : ""}${sp.marketplace ? `&marketplace=${sp.marketplace}` : ""}`} className={cx("block px-4 py-2.5 hover:bg-pw-panel2", sel?.id === p.id && "bg-pw-violet/10")}>
                    <div className="truncate text-[13px] font-medium">{p.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-pw-muted">
                      <Tag tone={STAGE_TONE[p.stage] ?? "muted"}>{p.stage.replace(/_/g, " ")}</Tag>
                      <span>{p.marketplace}</span>·<span className="tabular-nums">{usd(p.priceUsd)}</span>·<span>{ago(p.createdAt)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {sel ? (() => {
          const client = w.clients.find((c) => c.id === sel.clientId);
          const tasks = w.tasks.filter((t) => t.projectId === sel.id);
          const dels = w.deliverables.filter((d) => d.projectId === sel.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          const reviews = w.reviews.filter((r) => r.projectId === sel.id).sort((a, b) => b.at.localeCompare(a.at));
          const pays = w.payments.filter((p) => p.projectId === sel.id && isCollected(p));
          const collected = pays.reduce((a, p) => a + p.grossUsd, 0);
          const actual = Math.round(tasks.reduce((a, t) => a + t.costUsd, 0) * 100) / 100;
          const reached = Math.max(STAGE_STEP[sel.stage], ...sel.timeline.map((t) => STAGE_STEP[t.stage] ?? 0));
          const overdue = sel.dueAt && !sel.deliveredAt && sel.dueAt < new Date().toISOString();
          return (
            <div className="min-w-0 space-y-4">
              <Panel title={sel.title} action={<Tag tone={STAGE_TONE[sel.stage] ?? "muted"}>{sel.stage.replace(/_/g, " ")}</Tag>}>
                <div className="grid gap-3 text-[12.5px] sm:grid-cols-2 lg:grid-cols-4">
                  <div><div className="text-pw-muted">Client</div><div className="font-medium">{client?.name ?? "—"}</div><div className="mt-0.5">{client?.aiAssistanceAuthorized ? <Tag tone="emerald">AI-assisted work authorized</Tag> : <Tag tone="amber">AI authorization pending</Tag>}</div></div>
                  <div><div className="text-pw-muted">Price (contracted)</div><div className="font-display text-[18px] font-semibold tabular-nums">{usd(sel.priceUsd)}</div><div className="text-pw-emerald">{usd(collected)} collected</div></div>
                  <div><div className="text-pw-muted">Cost</div><div className="tabular-nums">{usd(sel.estCostUsd)} <EstimateTag /></div><div className="tabular-nums">{usd(actual)} actual API</div></div>
                  <div><div className="text-pw-muted">Due</div><div className={cx("font-medium", overdue && "text-pw-red")}>{sel.dueAt ? new Date(sel.dueAt).toLocaleDateString() : "—"}{overdue && " · overdue"}</div><div className="text-pw-muted">Revisions: {sel.revisionCount}</div></div>
                </div>
                {sel.stage === "blocked" && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-pw-red/40 bg-pw-red/10 p-3 text-[12.5px]">
                    <span className="text-pw-red">Blocked: {sel.blockedReason ?? "see timeline"}</span>
                    <ActionButton action="advance_project" input={{ id: sel.id }}>Retry planning</ActionButton>
                  </div>
                )}
                <div className="mt-3">
                  <div className="mb-1 text-[11px] uppercase tracking-wider text-pw-muted">Requirements</div>
                  <ul className="list-disc space-y-0.5 pl-5 text-[12.5px]">{sel.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul>
                </div>
                <div className="mt-3 text-[11.5px] text-pw-muted">Customer portal: <Link className="text-pw-cyan" href={`/portal/${sel.portalToken}`}>/portal/{sel.portalToken.slice(0, 10)}…</Link></div>
              </Panel>

              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Production engine — 16 steps">
                  <ol className="space-y-1">
                    {PRODUCTION_STEPS.map((s) => {
                      const done = s.step <= reached;
                      const current = s.step === reached + 1 && !["paid", "cancelled"].includes(sel.stage);
                      return (
                        <li key={s.step} className="flex items-center gap-2 text-[12.5px]">
                          <span className={cx("grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold", done ? "bg-pw-emerald text-black" : current ? "bg-pw-violet text-pw-ink" : "border border-pw-line text-pw-muted")}>{done ? "✓" : s.step}</span>
                          <span className={done ? "" : "text-pw-muted"}>{s.label}</span>
                        </li>
                      );
                    })}
                  </ol>
                </Panel>
                <Panel title="Recorded timeline">
                  <ol className="relative space-y-2 border-l border-pw-line pl-4">
                    {[...sel.timeline].reverse().map((t, i) => (
                      <li key={i} className="text-[12px]">
                        <span className="absolute -left-[5px] mt-1 h-2.5 w-2.5 rounded-full bg-pw-violet" />
                        <div className="flex flex-wrap gap-2"><Tag tone={STAGE_TONE[t.stage] ?? "muted"}>{t.stage.replace(/_/g, " ")}</Tag><span className="text-pw-muted">{new Date(t.at).toLocaleString()}</span></div>
                        <div className="mt-0.5">{t.note}</div>
                      </li>
                    ))}
                  </ol>
                </Panel>
              </div>

              <Panel title={`Tasks (${tasks.length})`} pad={false}>
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
                  <table className="w-full min-w-[720px] text-[12.5px]">
                    <thead><tr className="border-b border-pw-line"><th className={th}>Task</th><th className={th}>Agent</th><th className={th}>Status</th><th className={th}>Depends on</th><th className={th}>Attempts</th><th className={th}>Cost</th></tr></thead>
                    <tbody className="divide-y divide-pw-line">
                      {tasks.map((t) => (
                        <tr key={t.id}>
                          <td className={td}><div className="font-medium">{t.title}</div><div className="text-[11px] text-pw-muted">{t.kind} · weight {t.weight}</div>{t.error && <div className="text-[11px] text-pw-amber">{t.error}</div>}</td>
                          <td className={td}>{t.agentId ? <Link href={`/workforce/agents/${t.agentId}`} className="font-mono text-pw-violet-hi">{t.agentId}</Link> : <span className="text-pw-red">unassigned</span>}</td>
                          <td className={td}><Tag tone={TASK_TONE[t.status] ?? "muted"}>{t.status.replace(/_/g, " ")}</Tag> {t.outputSimulated && <SimTag />}</td>
                          <td className={cx(td, "text-[11.5px] text-pw-muted")}>{deps.filter((d) => d.taskId === t.id).map((d) => tasks.find((x) => x.id === d.dependsOn)?.title ?? d.dependsOn).join(", ") || "—"}</td>
                          <td className={cx(td, "tabular-nums")}>{t.attempts}/{t.maxAttempts}</td>
                          <td className={cx(td, "tabular-nums")}>{usd(t.costUsd)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title={`Deliverables (${dels.length})`}>
                  {dels.length === 0 ? <div className="text-[12.5px] text-pw-muted">No deliverables stored yet.</div> : (
                    <div className="space-y-2">
                      {dels.map((d) => (
                        <details key={d.id} className="rounded-lg border border-pw-line bg-pw-panel2/50 p-2">
                          <summary className="flex cursor-pointer flex-wrap items-center gap-1.5 text-[12.5px]">
                            <Tag tone={d.kind === "final" ? "emerald" : d.kind === "documentation" ? "cyan" : "muted"}>{d.kind}</Tag>
                            <span className="font-medium">{d.title}</span><span className="text-pw-muted">v{d.version}</span>{d.simulated && <SimTag />}
                          </summary>
                          <pre tabIndex={0} className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-[11.5px] text-pw-fg/90">{d.content}</pre>
                        </details>
                      ))}
                    </div>
                  )}
                </Panel>
                <Panel title={`QA reviews (${reviews.length})`}>
                  {reviews.length === 0 ? <div className="text-[12.5px] text-pw-muted">No reviews yet.</div> : (
                    <ul className="space-y-2">
                      {reviews.map((r) => (
                        <li key={r.id} className="rounded-lg border border-pw-line p-2 text-[12px]">
                          <div className="flex flex-wrap items-center gap-2"><Tag tone={r.passed ? "emerald" : "red"}>{r.passed ? "passed" : "failed"}</Tag><span className="font-display font-semibold tabular-nums">{r.score}</span><span className="text-pw-muted">{tasks.find((t) => t.id === r.taskId)?.title} · {r.reviewerAgentId}</span></div>
                          <div className="mt-1 text-pw-muted">{r.notes}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Record payment for this project">
                  <p className="mb-2 text-[12px] text-pw-muted">Only payments with a transaction reference count as collected. Reconciliation runs steps 15–16 (XP) automatically once the project is delivered and fully paid.</p>
                  <PaymentForm projectId={sel.id} contractId={sel.contractId} orderId={sel.orderId} marketplace={sel.marketplace} defaultAmount={Math.max(0, sel.priceUsd - collected) || undefined} />
                  {pays.length > 0 && <div className="mt-2 text-[11.5px] text-pw-muted">Recorded: {pays.map((p) => `${usd(p.grossUsd)} (${p.reference})`).join(", ")}</div>}
                </Panel>
                <Panel title="Verified client review">
                  <p className="mb-2 text-[12px] text-pw-muted">Record a review only with a link to where it is published. Five-star reviews award +100 XP once to each contributing agent. Reviews are never generated or solicited by agents.</p>
                  <ReviewForm projectId={sel.id} />
                </Panel>
              </div>
            </div>
          );
        })() : <Panel><Empty title="Select a project" /></Panel>}
      </div>
    </div>
  );
}
