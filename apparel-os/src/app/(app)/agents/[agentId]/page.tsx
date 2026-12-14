"use client";
import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw, X } from "lucide-react";
import { api, useAction, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Notice, Skeleton, StatusBadge, Tabs } from "@/components/ui";
import { ActivityFeed } from "@/components/feed";
import { AgentButtons } from "@/components/agents";
import type { AgentConfig, AgentTask, Expense } from "@/lib/types";
import type { AgentDef } from "@/lib/agents/registry";
import { ago, usd } from "@/lib/format";
import { entityHref } from "@/lib/links";

export default function AgentPage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = use(params);
  const q = useApi<{ agent: AgentDef; config: AgentConfig; tasks: AgentTask[]; expenses: Expense[]; spendTotal: number }>(`/api/agents/${agentId}`, { refetchInterval: 4000 });
  const [tab, setTab] = useState("");
  const task = useAction((v: { id: string; action: "retry" | "cancel" }) => api("/api/tasks", { body: v }), { success: "Updated" });
  if (q.error) return <Notice tone="red" title="Agent not found">{q.error.message}</Notice>;
  if (!q.data) return <Skeleton className="h-96" />;
  const { agent: a, config } = q.data;
  const tasks = q.data.tasks.filter((t) => !tab || t.status === tab);
  return (
    <>
      <Link href="/agents" className="mb-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="h-3 w-3" />Agent Control Center</Link>
      <div className="mb-1 flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold">{a.number} · {a.name}</h1><Badge tone={config.status === "active" ? "green" : config.status === "paused" ? "amber" : "red"} dot>{config.status}</Badge></div>
      <p className="mb-3 text-sm text-muted">{a.role}</p>
      <div className="mb-4"><AgentButtons a={{ ...a, config }} /></div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Tasks" sub="Persistent queue with leases, retries and exponential backoff" />
            <div className="p-3"><Tabs value={tab} onChange={setTab} items={["", "pending", "running", "done", "failed", "cancelled"].map((s) => ({ value: s, label: s || "All", count: s ? q.data!.tasks.filter((t) => t.status === s).length : undefined }))} /></div>
            <ul className="divide-y divide-line">
              {tasks.map((t) => {
                const href = t.entity ? entityHref(t.entity) : undefined;
                return (
                  <li key={t.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                    <StatusBadge status={t.status} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{href ? <Link className="hover:underline" href={href}>{t.label}</Link> : t.label}</div>
                      <div className="text-[11px] text-muted">{t.kind} · created {ago(t.createdAt)}{t.finishedAt && ` · finished ${ago(t.finishedAt)}`} · attempt {t.attempts}/{t.maxAttempts}{t.costUsd > 0 && ` · ${usd(t.costUsd, 4)}`}</div>
                      {t.status === "running" && t.progress.note && <div className="text-[11px] text-info">{t.progress.note}</div>}
                      {t.error && <div className="mt-0.5 line-clamp-2 text-[11px] text-bad">{t.error}</div>}
                    </div>
                    {(t.status === "failed" || t.status === "cancelled") && <Button size="sm" variant="outline" onClick={() => task.mutate({ id: t.id, action: "retry" })}><RotateCcw className="h-3.5 w-3.5" />Retry</Button>}
                    {t.status === "pending" && <Button size="sm" variant="ghost" onClick={() => task.mutate({ id: t.id, action: "cancel" })}><X className="h-3.5 w-3.5" />Cancel</Button>}
                  </li>
                );
              })}
              {!tasks.length && <li className="p-4 text-sm text-muted">No tasks.</li>}
            </ul>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Configuration" />
            <dl className="grid grid-cols-2 gap-y-1.5 p-4 text-sm">
              <dt className="text-muted">Schedule (UTC)</dt><dd className="text-right font-mono text-xs">{config.schedule || "on demand"}</dd>
              <dt className="text-muted">Shift</dt><dd className="text-right">{a.shift.replace("_", " ")}</dd>
              <dt className="text-muted">Daily budget</dt><dd className="text-right">{usd(config.dailyBudgetUsd)}</dd>
              <dt className="text-muted">Total spend</dt><dd className="text-right">{usd(q.data.spendTotal, 4)}</dd>
              <dt className="text-muted">AI</dt><dd className="text-right">{a.usesAi}</dd>
            </dl>
            <ul className="list-disc space-y-0.5 border-t border-line px-8 py-3 text-xs text-muted">{a.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
          </Card>
          <Card>
            <CardHeader title="Activity" />
            <div className="max-h-[60vh] overflow-y-auto"><ActivityFeed agent={a.id} limit={50} /></div>
          </Card>
        </div>
      </div>
    </>
  );
}
