"use client";
// TimelineChart — real-time operational timeline: agent execution events bucketed by hour (24 h) or day (7 d / 30 d).
// Hover shows exact counts; the range toggle re-buckets client-side. Only real backend events are plotted.
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TIP } from "@/components/pw/charts";
import { cx } from "@/components/pw/ui";
import { chart, color } from "./tokens";

export interface TimelineEvent { at: string; type: string }
const GROUPS = [
  { key: "completed", label: "Completed", color: color.success, types: ["task_completed", "promoted", "achievement"] },
  { key: "active", label: "Started / progress", color: color.accent, types: ["task_started", "task_progress", "collaborating", "message", "resumed"] },
  { key: "approval", label: "Awaiting approval", color: color.warning, types: ["awaiting_approval", "paused"] },
  { key: "failed", label: "Failed", color: color.danger, types: ["task_failed"] },
] as const;
const RANGES = { "24h": { buckets: 24, ms: 3_600_000 }, "7d": { buckets: 7, ms: 86_400_000 }, "30d": { buckets: 30, ms: 86_400_000 } } as const;
type Range = keyof typeof RANGES;

export function TimelineChart({ events, height = 200, initial = "24h" }: { events: TimelineEvent[]; height?: number; initial?: Range }) {
  const [range, setRange] = useState<Range>(initial);
  const data = useMemo(() => {
    const { buckets, ms } = RANGES[range];
    const now = Date.now();
    const end = ms === 3_600_000 ? Math.ceil(now / ms) * ms : new Date(new Date().setHours(24, 0, 0, 0)).getTime();
    const rows = Array.from({ length: buckets }, (_, i) => {
      const t = new Date(end - (buckets - i) * ms);
      const label = ms === 3_600_000 ? `${String(t.getHours()).padStart(2, "0")}:00` : `${t.getMonth() + 1}/${t.getDate()}`;
      return { label, completed: 0, active: 0, approval: 0, failed: 0 } as Record<string, number | string>;
    });
    for (const e of events) {
      const idx = buckets - 1 - Math.floor((end - 1 - new Date(e.at).getTime()) / ms);
      if (idx < 0 || idx >= buckets) continue;
      const g = GROUPS.find((x) => (x.types as readonly string[]).includes(e.type));
      if (g) rows[idx][g.key] = (rows[idx][g.key] as number) + 1;
    }
    return rows;
  }, [events, range]);
  const total = data.reduce((a, r) => a + GROUPS.reduce((s, g) => s + (r[g.key] as number), 0), 0);

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-os-text2">
          {GROUPS.map((g) => <li key={g.key} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: g.color }} />{g.label}</li>)}
        </ul>
        <div role="radiogroup" aria-label="Timeline range" className="flex rounded-xl border border-white/[0.06] bg-black/20 p-0.5">
          {(Object.keys(RANGES) as Range[]).map((r) => (
            <button key={r} role="radio" aria-checked={range === r} onClick={() => setRange(r)} className={cx("min-h-7 rounded-[9px] px-2.5 text-[11.5px] font-medium transition duration-200 pointer-coarse:min-h-9", range === r ? "bg-white/[0.08] text-os-text" : "text-os-text2 hover:text-os-text")}>{r}</button>
          ))}
        </div>
      </div>
      {total === 0 ? (
        <div className="grid flex-1 place-items-center rounded-2xl border border-dashed border-white/[0.07] text-[12.5px] text-os-text2" style={{ minHeight: height }}>No agent events in this window.</div>
      ) : (
        <div style={{ height }} className="flex-1" role="img" aria-label={`${total} agent events in the last ${range}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
              <CartesianGrid stroke={chart.grid} strokeDasharray="2 6" vertical={false} />
              <XAxis dataKey="label" stroke={chart.axis} fontSize={10.5} tickLine={false} axisLine={false} minTickGap={18} />
              <YAxis stroke={chart.axis} fontSize={10.5} tickLine={false} axisLine={false} allowDecimals={false} width={28} />
              <Tooltip {...TIP} cursor={{ fill: "rgba(255,255,255,0.03)" }} formatter={(v, n) => [String(v), GROUPS.find((g) => g.key === n)?.label ?? String(n)]} />
              {GROUPS.map((g, i) => <Bar key={g.key} dataKey={g.key} stackId="a" fill={g.color} radius={i === GROUPS.length - 1 ? [4, 4, 0, 0] : 0} animationDuration={300} />)}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
