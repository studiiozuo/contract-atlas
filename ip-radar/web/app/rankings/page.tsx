"use client";
import { useState } from "react";
import { HBars } from "@/components/charts";
import { Card, ErrorNote, inputCls, Loading, Page, StatusBadge, StoryLink, Table, Tag } from "@/components/ui";
import { useApi } from "@/lib/api";

type Rank = {
  rank: number; story_id: number; title: string; author: string | null; score: number; provisional: boolean; copyright_status: string;
  saturation: string | null; categories: string[];
  dimensions: { key: string; label: string; points: number; weight: number; basis: string }[];
};

const SHORT: Record<string, string> = {
  copyright_evidence: "Copyright", audience_demand: "Demand", franchise_scalability: "Franchise", storytelling_potential: "Story",
  animation_feasibility: "Animation", viral_potential: "Viral", merchandise_potential: "Merch", competitive_opportunity: "Competition",
  production_economics: "Economics",
};

export default function Rankings() {
  const [eligibleOnly, setEligibleOnly] = useState(true);
  const [category, setCategory] = useState("");
  const { data, error, loading } = useApi<{ ranking: Rank[] }>(
    `/api/rankings?eligible_only=${eligibleOnly}&limit=100${category ? `&category=${encodeURIComponent(category)}` : ""}`,
  );
  const cats = useApi<{ categories: string[] }>("/api/radar", { live: false });
  const rows = data?.ranking ?? [];
  const keys = rows[0]?.dimensions.map((d) => d.key) ?? Object.keys(SHORT);

  return (
    <Page
      title="Franchise Rankings"
      subtitle="Ranked by the 100-point opportunity score. Only research-cleared (GREEN) stories are eligible by default: a commercial score never overrides copyright."
      actions={
        <>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
            <option value="">All categories</option>
            {(cats.data?.categories ?? []).map((c) => <option key={c}>{c}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-[12px] text-ink-2">
            <input type="checkbox" checked={!eligibleOnly} onChange={(e) => setEligibleOnly(!e.target.checked)} /> Include ineligible (for comparison)
          </label>
        </>
      }
    >
      <ErrorNote error={error} />
      {loading && !data ? <Loading /> : (
        <div className="grid gap-3">
          <Card title="Top 15 by total score">
            <HBars data={rows.slice(0, 15).map((r) => ({ name: r.title.length > 34 ? r.title.slice(0, 33) + "…" : r.title, value: r.score }))} valueLabel="Score" format={(v) => v.toFixed(1)} color="#3ddc84" />
          </Card>
          <Card title="Score composition" pad={false}>
            <div className="px-4 pt-3 text-[11px] text-ink-3">Each cell: points earned of the dimension weight. Bar length = share of that dimension’s weight earned.</div>
            <Table>
              <thead>
                <tr>
                  <th>#</th><th>Story</th><th>Status</th><th className="text-right">Total</th>
                  {keys.map((k) => <th key={k} className="text-center">{SHORT[k] ?? k}</th>)}
                  <th>Saturation</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.story_id}>
                    <td className="tabular text-ink-2">{r.rank}</td>
                    <td className="max-w-[260px]"><StoryLink id={r.story_id} title={r.title} /><div className="truncate text-[11px] text-ink-3">{r.author}</div></td>
                    <td><StatusBadge status={r.copyright_status} compact /></td>
                    <td className="tabular text-right font-semibold">{r.score.toFixed(1)}{r.provisional && <span className="ml-1 text-[10px] font-normal text-warn" title="Provisional">p</span>}</td>
                    {keys.map((k) => {
                      const d = r.dimensions.find((x) => x.key === k);
                      const frac = d && d.weight ? d.points / d.weight : 0;
                      return (
                        <td key={k} className="text-center" title={d ? `${d.label}: ${d.points} / ${d.weight} (${d.basis})` : ""}>
                          <div className="mx-auto h-1.5 w-12 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-radar" style={{ width: `${frac * 100}%` }} /></div>
                          <div className="tabular mt-0.5 text-[10px] text-ink-2">{d ? d.points.toFixed(1) : "—"}</div>
                        </td>
                      );
                    })}
                    <td>{r.saturation && <Tag tone={r.saturation === "high" ? "warn" : undefined}>{r.saturation}</Tag>}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={14} className="py-8 text-center text-ink-2">Nothing ranked yet.</td></tr>}
              </tbody>
            </Table>
          </Card>
        </div>
      )}
    </Page>
  );
}
