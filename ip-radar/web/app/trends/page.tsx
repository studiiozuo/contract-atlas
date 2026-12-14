"use client";
import { HBars } from "@/components/charts";
import { Card, ErrorNote, Loading, Page, StatusBadge, StoryLink, Table, Tag } from "@/components/ui";
import { fmtNum, useApi } from "@/lib/api";
import { CATEGORICAL } from "@/lib/theme";

type Row = {
  id: number; title: string; categories: string[]; status: string; downloads_30d: number | null; want_to_read: number | null;
  editions: number | null; youtube_top_views: number | null; ia_downloads: number | null; saturation: string | null;
  metrics: Record<string, { value: number; source: string; retrieved_at?: string; url?: string }>;
};
type Resp = { rows: Row[]; by_category: { category: string; titles: number; downloads_30d: number }[]; sources: Record<string, boolean>; note: string };

export default function Trends() {
  const { data, error, loading } = useApi<Resp>("/api/trends");
  return (
    <Page title="Trend Intelligence" subtitle="Measured reader-interest signals from public catalogs, with source and retrieval date. Nothing here is estimated or invented.">
      <ErrorNote error={error} />
      {loading && !data ? <Loading /> : data && (
        <div className="grid gap-3">
          <div className="rounded-lg border border-line bg-surface px-3 py-2 text-[12px] text-ink-2">
            {data.note}{" "}
            Sources: {Object.entries(data.sources).map(([k, v]) => <Tag key={k} tone={v ? "radar" : "warn"}>{k}: {v ? "on" : "not configured"}</Tag>)}
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            <Card title="Project Gutenberg downloads (last 30 days), top 15 titles">
              <HBars data={data.rows.filter((r) => r.downloads_30d).slice(0, 15).map((r) => ({ name: r.title.length > 32 ? r.title.slice(0, 31) + "…" : r.title, value: r.downloads_30d! }))} valueLabel="Downloads (30d)" color={CATEGORICAL[0]} />
            </Card>
            <Card title="Downloads by category (sum of tracked titles)">
              <HBars data={data.by_category.slice(0, 15).map((c) => ({ name: c.category, value: c.downloads_30d }))} valueLabel="Downloads (30d)" color={CATEGORICAL[2]} />
            </Card>
          </div>
          <Card title="All measured signals" pad={false}>
            <Table>
              <thead>
                <tr><th>Story</th><th>Status</th><th className="text-right">PG downloads 30d</th><th className="text-right">Open Library want-to-read</th><th className="text-right">OL editions</th><th className="text-right">IA downloads</th><th className="text-right">YouTube top views</th><th>Saturation (assessed)</th></tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="max-w-[300px]"><StoryLink id={r.id} title={r.title} /></td>
                    <td><StatusBadge status={r.status} compact /></td>
                    {(["downloads_30d", "want_to_read", "editions", "ia_downloads", "youtube_top_views"] as const).map((k) => (
                      <td key={k} className="tabular text-right">{fmtNum(r[k])}</td>
                    ))}
                    <td>{r.saturation ?? "—"}</td>
                  </tr>
                ))}
                {data.rows.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-ink-2">No measured signals yet. Demand analysis runs after copyright research.</td></tr>}
              </tbody>
            </Table>
          </Card>
        </div>
      )}
    </Page>
  );
}
