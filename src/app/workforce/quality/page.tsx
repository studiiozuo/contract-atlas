import Link from "next/link";
import { HBars } from "@/components/pw/charts";
import { Kpi, PageTitle, Panel, SimTag, Tag, ago, cx, pct } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { qualityScore } from "@/lib/pw/progression";
import { loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

export default async function QualityPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const reviews = [...w.reviews].sort((a, b) => b.at.localeCompare(a.at));
  const failed = reviews.filter((r) => !r.passed);
  const rejected = w.tasks.filter((t) => t.status === "rejected");
  const avg = qualityScore(reviews.map((r) => r.score));
  const byAgent = w.agents
    .map((a) => {
      const mine = reviews.filter((r) => w.tasks.find((t) => t.id === r.taskId)?.agentId === a.id);
      return { label: `${a.id.slice(5)} ${a.name}`, value: qualityScore(mine.map((r) => r.score)) ?? 0, n: mine.length };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.value - a.value);
  const checkStats = new Map<string, { pass: number; fail: number }>();
  for (const r of reviews) for (const c of r.automated) {
    const s = checkStats.get(c.check) ?? { pass: 0, fail: 0 };
    s[c.passed ? "pass" : "fail"]++;
    checkStats.set(c.check, s);
  }
  const task = (id: string) => w.tasks.find((t) => t.id === id);

  return (
    <div className="space-y-4">
      <PageTitle kicker="Quality Control" title="Deliverable quality" sub="Every deliverable passes deterministic checks (substance, requirement coverage, no fabricated credentials or testimonials, no placeholders, no duplicates) and a QA Engineer review before it can be approved. Failures create revisions and a training recommendation." />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <Kpi label="Reviews" value={reviews.length} />
        <Kpi label="Average QA score" value={avg ?? "—"} tone="emerald" />
        <Kpi label="Failure rate" value={pct(reviews.length ? failed.length / reviews.length : null)} tone={failed.length ? "amber" : "fg"} />
        <Kpi label="Revisions requested" value={w.projects.reduce((a, p) => a + p.revisionCount, 0)} />
        <Kpi label="Rejected after max revisions" value={rejected.length} tone={rejected.length ? "red" : "fg"} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="QA score by agent">
          {byAgent.length ? <HBars data={byAgent.map(({ label, value }) => ({ label, value }))} color="#10b981" format="num" /> : <div className="text-[12.5px] text-pw-muted">No reviewed tasks yet.</div>}
        </Panel>
        <Panel title="Automated checks">
          <ul className="divide-y divide-pw-line text-[12.5px]">
            {[...checkStats.entries()].map(([k, s]) => (
              <li key={k} className="flex items-center justify-between gap-2 py-1.5"><span>{k}</span><span className="tabular-nums"><span className="text-pw-emerald">{s.pass} pass</span> · <span className={s.fail ? "text-pw-red" : "text-pw-muted"}>{s.fail} fail</span></span></li>
            ))}
            {checkStats.size === 0 && <li className="py-2 text-pw-muted">No checks run yet.</li>}
          </ul>
        </Panel>
      </div>
      {rejected.length > 0 && (
        <Panel title="Rejected after maximum revisions">
          <ul className="space-y-1 text-[12.5px]">{rejected.map((t) => <li key={t.id}><Link className="text-pw-cyan" href={`/workforce/projects?id=${t.projectId}`}>{t.title}</Link> <span className="text-pw-muted">· {t.agentId} · {t.attempts} attempts</span></li>)}</ul>
        </Panel>
      )}
      <Panel title={`Review log (${reviews.length})`}>
        <div className="space-y-2">
          {reviews.slice(0, 50).map((r) => {
            const t = task(r.taskId);
            return (
              <details key={r.id} className="rounded-lg border border-pw-line bg-pw-panel2/40 p-2.5" open={!r.passed}>
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-[12.5px]">
                  <Tag tone={r.passed ? "emerald" : "red"}>{r.passed ? "passed" : "failed"}</Tag>
                  <span className="font-display text-[15px] font-semibold tabular-nums">{r.score}</span>
                  <span className="font-medium">{t?.title ?? r.taskId}</span>
                  <span className="text-pw-muted">by {t?.agentId ?? "—"} · reviewed by {r.reviewerAgentId} · {ago(r.at)}</span>
                  {t?.outputSimulated && <SimTag />}
                </summary>
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                  {r.automated.map((c) => (
                    <li key={c.check} className="flex gap-2 text-[11.5px]"><span className={cx("font-bold", c.passed ? "text-pw-emerald" : "text-pw-red")}>{c.passed ? "✓" : "✗"}</span><span>{c.check}</span><span className="text-pw-muted">— {c.detail}</span></li>
                  ))}
                </ul>
                <div className="mt-2 text-[11.5px] text-pw-muted">Notes: {r.notes}</div>
              </details>
            );
          })}
          {reviews.length === 0 && <div className="text-[12.5px] text-pw-muted">No QA reviews recorded.</div>}
        </div>
      </Panel>
    </div>
  );
}
