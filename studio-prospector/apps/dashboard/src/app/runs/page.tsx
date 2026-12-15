import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/page-header";
import { RunPipelineButton } from "@/components/run-pipeline";
import { listRuns, runDialogProps, runState } from "@/lib/data";
import { fmtDateTime, fmtDuration, fmtInt, fmtUsd } from "@/lib/format";
import { RunStatusBadge } from "@/lib/status";
import { cn } from "@/lib/utils";
import { RerunButton } from "./rerun-button";

export const metadata: Metadata = { title: "Agent runs" };

const AGENT_FILTERS = [
  { v: "", label: "All" },
  { v: "orchestrator", label: "Pipeline" },
  { v: "scout", label: "Scout" },
  { v: "researcher", label: "Researcher" },
  { v: "scorer", label: "Scorer" },
  { v: "copywriter", label: "Copywriter" },
  { v: "mcp", label: "MCP calls" },
];
const STATUS_FILTERS = ["", "running", "succeeded", "failed", "cancelled"];
const STATUS_LABEL: Record<string, string> = { "": "Any status", running: "Running", succeeded: "Succeeded", failed: "Failed", cancelled: "Cancelled" };
const RERUNNABLE = new Set(["orchestrator", "scout", "researcher", "scorer", "copywriter"]);

function summary(output: unknown): string | null {
  if (!output || typeof output !== "object") return null;
  const o = output as Record<string, unknown>;
  if (typeof o.found === "number") {
    return `found ${o.found} · qualified ${o.qualified ?? 0} · drafted ${o.drafted ?? 0}${Array.isArray(o.failed) && o.failed.length ? ` · ${o.failed.length} failed` : ""}`;
  }
  return null;
}

export default async function RunsPage({ searchParams }: { searchParams: Promise<{ agent?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const agent = AGENT_FILTERS.some((f) => f.v === sp.agent) ? sp.agent ?? "" : "";
  const status = STATUS_FILTERS.includes(sp.status ?? "") ? sp.status ?? "" : "";
  const [{ rows, total, page, pages }, run] = await Promise.all([
    listRuns({ agent, status, page: Number(sp.page) || 1 }),
    runDialogProps(),
  ]);
  const href = (p: Record<string, string>) => {
    const q = new URLSearchParams({ agent, status, ...p });
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    return `/runs${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Agent runs"
        description="Every pipeline run, agent call and MCP tool call, with tokens and cost."
        actions={<RunPipelineButton {...run} />}
      />
      <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
        <nav aria-label="Filter by agent" className="flex flex-wrap gap-1">
          {AGENT_FILTERS.map((f) => (
            <Link key={f.v} href={href({ agent: f.v, page: "" })} aria-current={agent === f.v ? "true" : undefined}
              className={cn("rounded-md px-2 py-1 text-muted-foreground hover:bg-card hover:text-foreground", agent === f.v && "bg-card font-medium text-foreground shadow-xs")}>
              {f.label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Filter by status" className="flex flex-wrap gap-1">
          {STATUS_FILTERS.map((s) => (
            <Link key={s} href={href({ status: s, page: "" })} aria-current={status === s ? "true" : undefined}
              className={cn("rounded-md px-2 py-1 text-muted-foreground hover:bg-card hover:text-foreground", status === s && "bg-card font-medium text-foreground shadow-xs")}>
              {STATUS_LABEL[s]}
            </Link>
          ))}
        </nav>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="px-3 py-2 font-medium">Run</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="hidden px-3 py-2 font-medium md:table-cell">Started</th>
              <th className="hidden px-3 py-2 font-medium lg:table-cell">Duration</th>
              <th className="px-3 py-2 text-right font-medium">Tokens</th>
              <th className="px-3 py-2 text-right font-medium">Cost</th>
              <th className="px-3 py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const input = (r.input ?? {}) as Record<string, unknown>;
              const what = r.agent === "orchestrator"
                ? input.continueOnly ? "Continue existing leads" : `${String(input.icp ?? "")} · ${String(input.location ?? "")}`
                : r.companyName ?? (r.agent.startsWith("mcp:") ? "Called outside a pipeline run" : null);
              return (
                <tr key={r.id} className="border-b align-top last:border-0 hover:bg-muted/40">
                  <td className="max-w-md px-3 py-2">
                    <Link href={`/runs/${r.id}`} className="font-medium hover:underline">{r.agent === "orchestrator" ? "Pipeline" : r.agent}</Link>
                    {r._count.children > 0 && <span className="ml-2 text-xs text-muted-foreground tabular">{r._count.children} steps</span>}
                    {what && <div className="truncate text-xs text-muted-foreground">{what}</div>}
                    {summary(r.output) && <div className="text-xs text-muted-foreground">{summary(r.output)}</div>}
                    {r.error && <div className="mt-0.5 line-clamp-2 text-xs text-critical">{r.error}</div>}
                  </td>
                  <td className="px-3 py-2"><RunStatusBadge status={runState(r)} /></td>
                  <td className="hidden px-3 py-2 text-xs whitespace-nowrap text-muted-foreground md:table-cell">{fmtDateTime(r.startedAt)}</td>
                  <td className="hidden px-3 py-2 text-xs text-muted-foreground lg:table-cell tabular">{fmtDuration(r.startedAt, r.finishedAt)}</td>
                  <td className="px-3 py-2 text-right text-xs tabular">{fmtInt(r.inputTokens + r.outputTokens)}</td>
                  <td className="px-3 py-2 text-right tabular">{fmtUsd(r.costUsd)}</td>
                  <td className="px-3 py-2 text-right">
                    {RERUNNABLE.has(r.agent) && runState(r) !== "running" && <RerunButton id={r.id} agent={r.agent} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <Empty>No runs match.</Empty>}
      </div>
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
          <span className="tabular">{total} runs · page {page} of {pages}</span>
          <span className="flex gap-3">
            {page > 1 && <Link href={href({ page: String(page - 1) })} className="hover:text-foreground">Newer</Link>}
            {page < pages && <Link href={href({ page: String(page + 1) })} className="hover:text-foreground">Older</Link>}
          </span>
        </div>
      )}
    </>
  );
}
