"use client";
import { Activity, Pause, Play, Radar } from "lucide-react";
import Link from "next/link";
import { HBars } from "@/components/charts";
import { AgentDot, Btn, Card, Disclaimer, ErrorNote, Loading, Page, ScoreBar, Stat, StatusBadge, StoryLink, Table, Tag } from "@/components/ui";
import { api, fmtMoney, fmtNum, timeAgo, useApi } from "@/lib/api";
import { useEvents } from "@/lib/events";
import type { Story } from "@/lib/types";

type Dash = {
  kpis: Record<string, number | string | Record<string, number>>;
  status_breakdown: Record<string, number>;
  categories: Record<string, number>;
  top: Story[];
  agents: { code: string; name: string; status: string; completed: number; failures: number; queued: number }[];
  activity: { id: number; ts: string; level: string; agent: string | null; message: string }[];
  scanner: { paused?: boolean; last_scan_at?: string | null; interval_hours?: number; max_new_per_scan: number };
  pipeline: Record<string, number>;
};

const PIPE = ["DISCOVERED", "DEDUPLICATED", "COPYRIGHT_RESEARCHED", "TREND_ANALYZED", "SCORED", "EXECUTIVE_REVIEW", "HUMAN_APPROVAL",
  "FRANCHISE_DEVELOPMENT", "SEASON_DEVELOPMENT", "PRODUCTION_APPROVAL", "ANIMATION", "QUALITY_CONTROL", "DISTRIBUTION_APPROVAL"];

export default function CommandCenter() {
  const { data, error, loading } = useApi<Dash>("/api/dashboard");
  const { events } = useEvents();
  const k = data?.kpis ?? {};
  const n = (key: string) => (typeof k[key] === "number" ? (k[key] as number) : 0);
  const rev = (k.revenue_scenarios as Record<string, number>) || {};

  return (
    <Page
      title="Command Center"
      subtitle="Live state of discovery, copyright research, scoring and production. Every number on this page is counted from the database."
      actions={
        <>
          <Btn variant="primary" icon={<Radar size={14} />} onClick={() => api.post("/api/scan", {})} success="Scan queued for the IP Scout">
            Scan now
          </Btn>
          {data?.scanner?.paused ? (
            <Btn icon={<Play size={14} />} onClick={() => api.post("/api/scan/resume")} success="Scanner resumed">Resume scanning</Btn>
          ) : (
            <Btn icon={<Pause size={14} />} onClick={() => api.post("/api/scan/pause")} success="Scanner paused">Pause scanning</Btn>
          )}
        </>
      }
    >
      <ErrorNote error={error} />
      {loading && !data ? <Loading /> : data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
            <Stat label="Stories discovered" value={fmtNum(n("stories_discovered"))} tone="radar" hint={n("demo_records") ? `${n("demo_records")} demo records` : "all from live catalogs"} />
            <Stat label="Research-cleared (GREEN)" value={fmtNum(n("research_cleared"))} hint="Automated research, not legal advice" />
            <Stat label="Need copyright review" value={fmtNum(n("needs_copyright_review"))} hint="YELLOW + GREY" />
            <Stat label="Restricted (RED)" value={fmtNum(n("restricted"))} />
            <Stat label="Rated above 80" value={fmtNum(n("rated_above_80"))} hint={`${n("rated_above_90")} above 90`} />
            <Stat label="Approved IP" value={fmtNum(n("approved_franchises"))} hint={`${n("pending_approvals")} approvals pending`} />
            <Stat label="Franchises" value={fmtNum(n("franchises"))} hint={`${n("seasons_in_development")} seasons in development`} />
            <Stat label="Episodes scripted" value={fmtNum(n("episodes_scripted"))} hint={`${n("episodes_completed")} rendered / QC / approved`} />
            <Stat label="Logged spend (month)" value={fmtMoney(n("production_expenses_logged"), 2)} hint="Metered LLM usage + recorded renders" />
            <Stat label="Est. season direct cost" value={fmtMoney(n("est_season_direct_cost"))} hint="From your cost assumptions" />
            <Stat label="Booked revenue" value={fmtMoney(n("booked_revenue"))} hint="Signed client work only" />
            <Stat label="Active agents" value={`${n("active_agents")} / 12`} />
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            <Card title="Speculative annual revenue scenarios" className="lg:col-span-1" actions={<Link href="/finance" className="text-[12px] text-radar">Model →</Link>}>
              <div className="grid grid-cols-3 gap-2">
                {(["conservative", "base", "aggressive"] as const).map((s) => (
                  <div key={s} className="rounded-lg border border-line bg-bg px-3 py-2">
                    <div className="text-[11px] capitalize text-ink-2">{s}</div>
                    <div className="tabular text-[15px] font-semibold">{fmtMoney(rev[s])}</div>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-ink-3">Scenarios use planned (unsigned) client volume and placeholder view/RPM inputs. Only booked revenue is real.</p>
            </Card>
            <Card title="Pipeline" className="lg:col-span-2">
              <div className="flex flex-wrap gap-1.5">
                {PIPE.map((p, i) => (
                  <div key={p} className="flex items-center gap-1.5">
                    <div className={`rounded-md border px-2 py-1 text-[11px] ${data.pipeline[p] ? "border-radar/50 bg-radar/10" : "border-line text-ink-3"}`}>
                      {p.replaceAll("_", " ").toLowerCase()} <span className="tabular ml-1 font-semibold">{data.pipeline[p] ?? 0}</span>
                    </div>
                    {i < PIPE.length - 1 && <span className="text-ink-3">›</span>}
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-ink-3">Human gates: IP approval (before franchise development), production approval (before animation), distribution approval. Agents never publish, spend or start paid generation on their own.</p>
            </Card>
          </div>

          <div className="mt-3 grid gap-3 xl:grid-cols-3">
            <Card title="Top research-cleared opportunities" className="xl:col-span-2" pad={false} actions={<Link href="/rankings" className="text-[12px] text-radar">All rankings →</Link>}>
              {data.top.length === 0 ? (
                <p className="p-4 text-sm text-ink-2">No scored GREEN stories yet. Run a scan; agents research and score new finds automatically.</p>
              ) : (
                <Table>
                  <thead>
                    <tr><th>Story</th><th>Status</th><th>Score</th><th>Categories</th><th>Approval</th></tr>
                  </thead>
                  <tbody>
                    {data.top.map((s) => (
                      <tr key={s.id}>
                        <td><StoryLink id={s.id} title={s.title} demo={s.is_demo} /><div className="text-[11px] text-ink-3">{s.author}</div></td>
                        <td><StatusBadge status={s.copyright_status} compact /></td>
                        <td><ScoreBar value={s.overall_score} provisional={s.score_provisional} /></td>
                        <td className="max-w-[220px]"><div className="flex flex-wrap gap-1">{s.categories.slice(0, 2).map((c) => <Tag key={c}>{c}</Tag>)}</div></td>
                        <td className="text-[12px] text-ink-2">{s.approval_state}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
            <Card title="Copyright status" actions={<Link href="/copyright" className="text-[12px] text-radar">Review →</Link>}>
              <div className="space-y-2">
                {(["GREEN", "YELLOW", "RED", "GREY"] as const).map((s) => (
                  <div key={s} className="flex items-center justify-between">
                    <StatusBadge status={s} />
                    <span className="tabular text-sm font-semibold">{data.status_breakdown[s] ?? 0}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3"><Disclaimer /></div>
            </Card>
          </div>

          <div className="mt-3 grid gap-3 xl:grid-cols-3">
            <Card title="Stories by category">
              <HBars
                data={Object.entries(data.categories).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }))}
                valueLabel="Stories"
              />
            </Card>
            <Card title="Agent workforce" actions={<Link href="/agents" className="text-[12px] text-radar">Open →</Link>}>
              <div className="grid grid-cols-2 gap-1.5">
                {data.agents.map((a) => (
                  <div key={a.code} className="flex items-center justify-between rounded-md border border-line bg-bg px-2 py-1.5 text-[12px]">
                    <span className="truncate"><span className="text-ink-3">{a.code}</span> {a.name}</span>
                    <AgentDot status={a.status} />
                  </div>
                ))}
              </div>
            </Card>
            <Card title="Live activity" actions={<Activity size={14} className="text-radar" />}>
              <ul className="max-h-[330px] space-y-1.5 overflow-y-auto text-[12px]">
                {(events.length ? events.slice(0, 30) : data.activity).map((a) => (
                  <li key={a.id} className="flex gap-2">
                    <span className="w-14 shrink-0 text-ink-3">{timeAgo(a.ts)}</span>
                    <span className={a.level === "error" ? "text-[#ff9a9a]" : a.level === "warn" ? "text-warn" : "text-ink-2"}>
                      {a.agent && <span className="text-radar">{a.agent} </span>}
                      {a.message}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </Page>
  );
}

