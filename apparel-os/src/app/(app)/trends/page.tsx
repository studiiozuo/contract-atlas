"use client";
import { useState } from "react";
import { ExternalLink, Layers, Radar, Sparkles, Star, X, CalendarDays } from "lucide-react";
import { api, useAction, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Empty, PageHeader, Skeleton, Tabs, DemoBadge, cn } from "@/components/ui";
import type { Trend } from "@/lib/types";
import { ago } from "@/lib/format";

const SCORE_LABELS: [keyof Trend["scores"], string][] = [["demand", "Demand"], ["competition", "Competition"], ["seasonality", "Seasonality"], ["profit", "Profit"], ["organic", "Organic"], ["ipRisk", "IP risk"]];

export default function TrendsPage() {
  const q = useApi<{ trends: Trend[]; upcoming: { title: string; peak: string; score: number; category: string }[] }>("/api/trends", { refetchInterval: 8000 });
  const [tab, setTab] = useState<"active" | "shortlisted" | "dismissed">("active");
  const act = useAction((b: Record<string, unknown>) => api<{ collection?: { id: string }; created?: number }>("/api/trends", { body: b }), {
    success: (r, b) => (b.action === "scan" ? "Trend scan queued — results appear within a minute" : b.action === "collection" ? "Collection planned" : b.action === "generate" ? `${r.created} designs queued` : "Updated"),
    onDone: (r, b) => { if (b.action === "collection" && r.collection) location.href = `/collections/${r.collection.id}`; },
  });
  const list = (q.data?.trends ?? []).filter((t) => (tab === "active" ? t.status !== "dismissed" : tab === "shortlisted" ? t.status === "shortlisted" : t.status === "dismissed"));
  return (
    <>
      <PageHeader icon={Radar} title="Trend Radar" sub="Opportunities ranked by demand, competition, seasonality, profit, organic potential and IP risk. Every trend lists its sources; calendar-only trends are labelled as heuristics." actions={<Button variant="primary" loading={act.isPending} onClick={() => act.mutate({ action: "scan" })}><Radar className="h-4 w-4" />Scan now</Button>} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <Tabs className="mb-3 w-fit" value={tab} onChange={setTab} items={[{ value: "active", label: "Active", count: q.data?.trends.filter((t) => t.status !== "dismissed").length }, { value: "shortlisted", label: "Shortlisted" }, { value: "dismissed", label: "Dismissed" }]} />
          {q.isLoading ? <Skeleton className="h-64" /> : list.length === 0 ? (
            <Empty icon={Radar} title="No trends yet" sub="Run a scan. The Trend Radar uses the seasonal calendar, Etsy marketplace data (when connected) and Claude web research (when an API key is set)." action={<Button variant="primary" onClick={() => act.mutate({ action: "scan" })}>Scan now</Button>} />
          ) : (
            <div className="space-y-3">
              {list.map((t, i) => (
                <Card key={t.id} className="p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-surface-2 text-lg font-semibold tabular-nums">{t.total}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted">#{i + 1}</span>
                        <h3 className="font-semibold">{t.title}</h3>
                        <Badge>{t.category}</Badge>
                        {t.status === "shortlisted" && <Badge tone="green">Shortlisted</Badge>}
                        {t.status === "in_production" && <Badge tone="blue">In production</Badge>}
                        {t.demo && <DemoBadge />}
                        <span className="text-[11px] text-muted">confidence {Math.round(t.confidence * 100)}% · {ago(t.researchedAt)}</span>
                      </div>
                      <p className="mt-1 text-sm text-muted">{t.summary}</p>
                      <div className="mt-2 grid grid-cols-3 gap-x-4 gap-y-1 sm:grid-cols-6">
                        {SCORE_LABELS.map(([k, l]) => (
                          <div key={k}>
                            <div className="flex justify-between text-[10px] text-muted"><span>{l}</span><span className="tabular-nums">{t.scores[k]}</span></div>
                            <div className="h-1 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full rounded-full", k === "ipRisk" || k === "competition" ? (t.scores[k] > 60 ? "bg-bad" : "bg-warn") : "bg-info")} style={{ width: `${t.scores[k]}%` }} /></div>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">{t.keywords.slice(0, 8).map((k) => <span key={k} className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">{k}</span>)}</div>
                      <div className="mt-2 space-y-0.5">
                        {t.sources.map((s, j) => (
                          <div key={j} className="flex items-center gap-1.5 text-[11px] text-muted">
                            <Badge tone={s.kind === "calendar" ? "gray" : "blue"}>{s.kind.replace("_", " ")}</Badge>
                            {s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 truncate hover:underline">{s.label}<ExternalLink className="h-3 w-3" /></a> : <span className="truncate">{s.label}</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1.5">
                      <Button size="sm" variant="primary" onClick={() => act.mutate({ action: "generate", id: t.id, count: 6 })}><Sparkles className="h-3.5 w-3.5" />Generate 6</Button>
                      {t.collectionId ? <Button size="sm" variant="outline" onClick={() => (location.href = `/collections/${t.collectionId}`)}><Layers className="h-3.5 w-3.5" />Collection</Button> : <Button size="sm" variant="outline" onClick={() => act.mutate({ action: "collection", id: t.id })}><Layers className="h-3.5 w-3.5" />Plan collection</Button>}
                      {t.status !== "shortlisted" && t.status !== "dismissed" && <Button size="sm" variant="ghost" onClick={() => act.mutate({ action: "shortlist", id: t.id })}><Star className="h-3.5 w-3.5" />Shortlist</Button>}
                      {t.status === "dismissed" ? <Button size="sm" variant="ghost" onClick={() => act.mutate({ action: "restore", id: t.id })}>Restore</Button> : <Button size="sm" variant="ghost" onClick={() => act.mutate({ action: "dismiss", id: t.id })}><X className="h-3.5 w-3.5" />Dismiss</Button>}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
        <Card className="h-fit">
          <CardHeader title="Retail calendar" sub="Upcoming moments (next 120 days)" />
          <ul className="divide-y divide-line">
            {q.data?.upcoming.map((u) => (
              <li key={u.title} className="flex items-center gap-2 px-4 py-2 text-sm">
                <CalendarDays className="h-3.5 w-3.5 text-muted" />
                <span className="flex-1 truncate">{u.title}</span>
                <span className="text-xs tabular-nums text-muted">{u.peak.slice(5)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
