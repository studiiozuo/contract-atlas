import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Field } from "@/components/bits";
import { PageHeader, Panel } from "@/components/page-header";
import { getRun, runState } from "@/lib/data";
import { fmtDateTime, fmtDuration, fmtInt, fmtUsd } from "@/lib/format";
import { RunStatusBadge } from "@/lib/status";
import { RerunButton } from "../rerun-button";

export const metadata: Metadata = { title: "Run" };
const RERUNNABLE = new Set(["orchestrator", "scout", "researcher", "scorer", "copywriter"]);

function Json({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <p className="text-sm text-muted-foreground">—</p>;
  return (
    <pre className="max-h-96 overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const data = await getRun((await params).id);
  if (!data) notFound();
  const { run, companies } = data;
  const state = runState(run);
  const lead = run.companyId ? companies.get(run.companyId) : null;

  return (
    <>
      <Link href={run.parent ? `/runs/${run.parent.id}` : "/runs"} className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-3" /> {run.parent ? `Parent ${run.parent.agent === "orchestrator" ? "pipeline" : run.parent.agent} run` : "Agent runs"}
      </Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{run.agent === "orchestrator" ? "Pipeline run" : run.agent} <RunStatusBadge status={state} /></span>}
        description={<span className="font-mono text-xs">{run.id}</span>}
        actions={RERUNNABLE.has(run.agent) && state !== "running" ? <RerunButton id={run.id} agent={run.agent} /> : null}
      />
      <Panel>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="Started">{fmtDateTime(run.startedAt)}</Field>
          <Field label="Duration">{fmtDuration(run.startedAt, run.finishedAt)}</Field>
          <Field label="Input tokens"><span className="tabular">{fmtInt(run.inputTokens)}</span></Field>
          <Field label="Output tokens"><span className="tabular">{fmtInt(run.outputTokens)}</span></Field>
          <Field label="Cost"><span className="tabular">{fmtUsd(run.costUsd)}</span></Field>
          <Field label="Lead">{run.companyId ? lead ? <Link href={`/leads/${run.companyId}`} className="hover:underline">{lead}</Link> : "Deleted" : "—"}</Field>
        </dl>
        {state === "stale" && <p className="mt-3 text-sm text-muted-foreground">Still marked running after 2 hours; the process most likely stopped without recording the end.</p>}
        {run.error && <p className="mt-3 rounded-md border border-critical/40 bg-critical/10 px-3 py-2 text-sm">{run.error}</p>}
      </Panel>

      {run.children.length > 0 && (
        <Panel className="mt-4" title={`Steps (${run.children.length})`} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Step</th>
                  <th className="px-3 py-2 font-medium">Lead</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Started</th>
                  <th className="px-3 py-2 text-right font-medium">Cost</th>
                </tr>
              </thead>
              <tbody>
                {run.children.map((c) => (
                  <tr key={c.id} className="border-b align-top last:border-0 hover:bg-muted/40">
                    <td className="px-3 py-2">
                      <Link href={`/runs/${c.id}`} className="font-medium hover:underline">{c.agent}</Link>
                      {c.error && <div className="line-clamp-2 text-xs text-critical">{c.error}</div>}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{c.companyId ? companies.get(c.companyId) ?? "Deleted" : "—"}</td>
                    <td className="px-3 py-2"><RunStatusBadge status={runState(c)} /></td>
                    <td className="hidden px-3 py-2 text-xs whitespace-nowrap text-muted-foreground md:table-cell">{fmtDateTime(c.startedAt)}</td>
                    <td className="px-3 py-2 text-right tabular">{fmtUsd(c.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Input"><Json value={run.input} /></Panel>
        <Panel title="Output"><Json value={run.output} /></Panel>
      </div>
    </>
  );
}
