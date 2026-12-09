"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { setUI, useStore } from "@/lib/store/store";
import { useScoredRows } from "@/lib/store/selectors";
import { getCategory } from "@/lib/categories";
import { Dialog, DialogContent } from "./ui/dialog";
import { Badge } from "./ui/badge";
import { ChartTooltip } from "./chart-tooltip";

export function CompareDialog() {
  const open = useStore((s) => s.ui.compareOpen);
  const mode = useStore((s) => s.scan.mode);
  const rows = useScoredRows();
  const by = new Map<string, { label: string; count: number; noSite: number; rating: number[]; high: number }>();
  for (const r of rows) {
    const id = r.categoryId ?? "other";
    const e = by.get(id) ?? { label: getCategory(id)?.label ?? "Other", count: 0, noSite: 0, rating: [], high: 0 };
    e.count++;
    if (r.websiteState === "not_listed") e.noSite++;
    if (r.rating != null) e.rating.push(r.rating);
    if (r.score.score >= 80) e.high++;
    by.set(id, e);
  }
  const data = [...by.values()]
    .map((e) => ({ ...e, noSitePct: Math.round((e.noSite / e.count) * 100), avg: e.rating.length ? e.rating.reduce((a, b) => a + b, 0) / e.rating.length : null }))
    .sort((a, b) => b.count - a.count);
  const h = Math.max(140, data.length * 30 + 30);
  return (
    <Dialog open={open} onOpenChange={(o) => setUI({ compareOpen: o })}>
      <DialogContent title="Category comparison" description="Based only on the results returned by your current scan — not a census of the area." wide className="max-w-4xl" data-testid="compare-dialog">
        {data.length === 0 ? (
          <p className="p-6 text-[13px] text-muted">Run a scan first; then this compares the categories it returned.</p>
        ) : (
          <div className="grid gap-6 p-5 md:grid-cols-2">
            {mode === "demo" && <Badge variant="demo" className="md:col-span-2 w-fit">DEMO DATA</Badge>}
            <ChartBlock title="Businesses returned" height={h}>
              <BarChart data={data} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" strokeOpacity={0.6} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={120} tick={{ fill: "var(--text)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "var(--panel-2)" }} content={<ChartTooltip format={(v) => `${v} businesses`} />} />
                <Bar dataKey="count" fill="var(--blue)" radius={[0, 4, 4, 0]} maxBarSize={16} />
              </BarChart>
            </ChartBlock>
            <ChartBlock title="Share with no website listed" height={h}>
              <BarChart data={data} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" strokeOpacity={0.6} />
                <XAxis type="number" domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fill: "var(--muted)", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={120} tick={{ fill: "var(--text)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "var(--panel-2)" }} content={<ChartTooltip format={(v) => `${v}% without a listed website`} />} />
                <Bar dataKey="noSitePct" fill="var(--amber)" radius={[0, 4, 4, 0]} maxBarSize={16} />
              </BarChart>
            </ChartBlock>
            <table className="text-[12px] md:col-span-2">
              <thead className="text-muted">
                <tr>
                  <th className="text-left font-normal">Category</th>
                  <th className="text-right font-normal">Returned</th>
                  <th className="text-right font-normal">No website listed</th>
                  <th className="text-right font-normal">Avg rating</th>
                  <th className="text-right font-normal">Score 80+</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.label} className="border-t border-line">
                    <td className="py-1">{d.label}</td>
                    <td className="tabular text-right">{d.count}</td>
                    <td className="tabular text-right">
                      {d.noSite} ({d.noSitePct}%)
                    </td>
                    <td className="tabular text-right">{d.avg ? d.avg.toFixed(2) : "—"}</td>
                    <td className="tabular text-right">{d.high}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChartBlock({ title, height, children }: { title: string; height: number; children: React.ReactElement }) {
  return (
    <div>
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</h3>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
