"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Card, CardHeader, Empty, PageHeader, Stat, Table } from "../ui";
import { VIZ } from "../charts";
import { num, pct, usd } from "@/lib/format";
import type { Analytics } from "@/lib/views/analytics";

interface Group { key: string; n: number; avg_views: number; avg_engagement: number; received_usd: number }
const axis = { stroke: VIZ.grid, tick: { fill: VIZ.axis, fontSize: 11 }, tickLine: false };

/** One measure, one series → no legend; the card title names it. Table view underneath. */
function GroupCard({ title, rows }: { title: string; rows: Group[] }) {
  return (
    <Card>
      <CardHeader title={title} sub="Average views per measured post" />
      <div className="p-3">
        {rows.length === 0 ? <p className="py-8 text-center text-xs text-muted">No measured posts yet.</p> : (
          <>
            <div style={{ height: Math.max(120, rows.length * 34 + 30) }} role="img" aria-label={`${title}: average views`}>
              <ResponsiveContainer>
                <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }} barCategoryGap={2}>
                  <CartesianGrid stroke={VIZ.grid} strokeOpacity={0.5} horizontal={false} />
                  <XAxis type="number" {...axis} />
                  <YAxis type="category" dataKey="key" {...axis} width={96} />
                  <Tooltip cursor={{ fill: "rgba(135,150,172,0.08)" }} contentStyle={{ background: "#0D1524", border: `1px solid ${VIZ.grid}`, borderRadius: 8, fontSize: 12 }} itemStyle={{ color: VIZ.text }} labelStyle={{ color: VIZ.axis }} formatter={(v) => num(Number(v))} />
                  <Bar dataKey="avg_views" name="Avg views" fill={VIZ.net} radius={[0, 4, 4, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="mt-2 text-xs text-muted">
              <summary className="cursor-pointer select-none">Table view</summary>
              <table className="num mt-2 w-full text-right">
                <thead><tr><th className="text-left">Group</th><th>Posts</th><th>Avg views</th><th>Engagement</th><th>Received</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.key}><td className="text-left">{r.key}</td><td>{r.n}</td><td>{num(r.avg_views)}</td><td>{pct(r.avg_engagement)}</td><td>{usd(r.received_usd)}</td></tr>)}</tbody>
              </table>
            </details>
          </>
        )}
      </div>
    </Card>
  );
}

export function AnalyticsView({ data: d }: { data: Analytics }) {
  return (
    <div>
      <PageHeader n="09" title="Analytics" sub="Performance from manually recorded metrics only (numbers you copy from the platform or campaign dashboard). Nothing here is estimated or synthesized." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Measured posts" value={num(d.measured_posts)} sub={`${d.rows.length} published`} />
        <Stat label="Approval rate" value={pct(d.approval_rate)} />
        <Stat label="Received / published clip" value={usd(d.reward_per_published_clip)} tone="accent" />
        <Stat label="Production cost (total)" value={usd(d.production_cost_total, 4)} tone="warn" />
        <Stat label="Net profit" value={usd(d.net_profit)} tone={d.net_profit < 0 ? "err" : "accent"} sub="received − expenses" />
      </div>
      {d.measured_posts < 3 && <p className="mt-3 rounded-lg border border-warn/40 bg-warn/10 p-2 text-xs text-warn">Insufficient data: record real view metrics for at least 3 published clips before drawing conclusions.</p>}

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <GroupCard title="By category" rows={d.by_category} />
        <GroupCard title="By platform" rows={d.by_platform} />
        <GroupCard title="By hook style" rows={d.by_hook} />
        <GroupCard title="By clip length" rows={d.by_length} />
        <GroupCard title="By caption style" rows={d.by_caption} />
        <GroupCard title="By campaign" rows={d.by_campaign} />
      </div>

      <Card className="mt-4">
        <CardHeader title="Experiments" sub="A/B variants tagged in the clip editor" />
        {d.experiments.length === 0 ? <p className="p-4 text-sm text-muted">No measured experiments. Tag clips with an experiment name and variant in the editor.</p> : (
          <Table head={["Experiment", "Variant", "Posts", "Avg views", "Avg completion"]}>
            {d.experiments.flatMap((e) => e.variants.map((v) => (
              <tr key={e.name + v.variant}><td>{e.name}</td><td><Badge tone="blue">{v.variant}</Badge></td><td className="num">{v.n}</td><td className="num">{num(v.avg_views)}</td><td className="num">{pct(v.avg_completion)}</td></tr>
            )))}
          </Table>
        )}
        {d.experiments.some((e) => e.variants.some((v) => v.n < 5)) && <p className="px-4 pb-3 text-[11px] text-muted">Variants with fewer than 5 posts are not statistically meaningful.</p>}
      </Card>

      <Card className="mt-4">
        <CardHeader title="Per-post performance" />
        {d.rows.length === 0 ? <div className="p-4"><Empty title="No published posts yet">Register published posts in Distribution, then record their metrics.</Empty></div> : (
          <Table head={["Clip", "Platform", "Category", "Length", "Views", "Eligible", "Watch", "Completion", "Engagement", "Received", "Cost", "Net"]}>
            {d.rows.map((r) => (
              <tr key={r.post_id}>
                <td className="max-w-[220px]"><a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="block truncate hover:text-accent">{r.title || r.url}</a><div className="truncate text-[10px] text-muted">{r.campaign}</div></td>
                <td className="text-xs">{r.platform}</td>
                <td className="text-xs">{r.category}</td>
                <td className="num text-xs">{r.length_s === null ? "—" : `${Math.round(r.length_s)}s`}</td>
                <td className="num">{r.measured ? num(r.views) : <Badge tone="gray">not measured</Badge>}</td>
                <td className="num">{r.measured ? num(r.eligible_views) : "—"}</td>
                <td className="num">{r.avg_watch_seconds === null ? "—" : `${r.avg_watch_seconds.toFixed(1)}s`}</td>
                <td className="num">{pct(r.completion_rate)}</td>
                <td className="num">{pct(r.engagement_rate)}</td>
                <td className="num">{usd(r.received_usd)}</td>
                <td className="num">{usd(r.cost_usd, 4)}</td>
                <td className={`num ${r.net_usd < 0 ? "text-err" : ""}`}>{usd(r.net_usd)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
