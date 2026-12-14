"use client";
import Link from "next/link";
import { Bot } from "lucide-react";
import { useApi } from "@/lib/client";
import { Badge, Card, PageHeader, Progress, Skeleton } from "@/components/ui";
import { ActivityFeed } from "@/components/feed";
import { AgentButtons, STATE_TONE, type AgentRow } from "@/components/agents";
import { ago, usd } from "@/lib/format";

export default function AgentsPage() {
  const q = useApi<{ agents: AgentRow[] }>("/api/agents", { refetchInterval: 4000 });
  return (
    <>
      <PageHeader icon={Bot} title="Agent Control Center" sub="Twelve agents work through one persistent task queue. Scheduled runs fire from the server scheduler (cron tick or worker), independent of any Claude Code session." />
      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="grid gap-3 md:grid-cols-2">
          {!q.data ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-48" />) : q.data.agents.map((a) => (
            <Card key={a.id} className="flex flex-col p-4">
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-xs font-semibold tabular-nums">{a.number}</div>
                <div className="min-w-0 flex-1">
                  <Link href={`/agents/${a.id}`} className="font-medium hover:underline">{a.name}</Link>
                  <div className="text-xs text-muted">{a.role}</div>
                </div>
                <Badge tone={STATE_TONE[a.state]} dot>{a.state}</Badge>
              </div>
              <div className="mt-3 min-h-10 text-xs">
                {a.current ? (
                  <>
                    <div className="mb-1 flex justify-between"><span className="truncate">{a.current.label}</span><span className="text-muted">{a.current.progress.done}/{a.current.progress.total}</span></div>
                    <Progress value={(a.current.progress.done / Math.max(1, a.current.progress.total)) * 100} />
                    {a.current.progress.note && <div className="mt-1 truncate text-muted">{a.current.progress.note}</div>}
                  </>
                ) : a.lastEvent ? <div className="line-clamp-2 text-muted">Last: {a.lastEvent.message} · {ago(a.lastEvent.at)}</div> : <div className="text-muted">No activity yet.</div>}
              </div>
              <div className="my-3 grid grid-cols-4 gap-2 text-center text-[11px]">
                <div><div className="text-sm font-semibold tabular-nums">{a.queued}</div><div className="text-muted">queued</div></div>
                <div><div className="text-sm font-semibold tabular-nums">{a.doneToday}</div><div className="text-muted">done today</div></div>
                <div><div className={`text-sm font-semibold tabular-nums ${a.failedToday ? "text-bad" : ""}`}>{a.failedToday}</div><div className="text-muted">failed</div></div>
                <div><div className="text-sm font-semibold tabular-nums">{usd(a.spendToday)}</div><div className="text-muted">of {usd(a.config.dailyBudgetUsd, 0)}</div></div>
              </div>
              <div className="mb-3 text-[11px] text-muted">{a.nextRun ? `Next scheduled run ${new Date(a.nextRun).toLocaleString()}` : a.config.schedule ? "Schedule paused" : "Runs on demand / events"} · {a.usesAi === "none" ? "no AI" : a.usesAi === "required" ? "needs AI" : "AI optional"}</div>
              <div className="mt-auto"><AgentButtons a={a} /></div>
            </Card>
          ))}
        </div>
        <Card className="h-fit xl:sticky xl:top-4">
          <div className="border-b border-line px-4 py-3 text-sm font-semibold">Live activity</div>
          <div className="max-h-[75vh] overflow-y-auto"><ActivityFeed limit={60} /></div>
        </Card>
      </div>
    </>
  );
}
