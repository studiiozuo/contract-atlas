"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--muted)", fontSize: 11, tickLine: false, axisLine: false } as const;

function Tip({ active, payload, label, fmt }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; fmt: (n: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-lg">
      <div className="mb-0.5 text-muted">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-fg">{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Single-series time chart (one hue, crosshair tooltip). */
export function TimeArea({ data, x, y, name, fmt = (n) => n.toLocaleString(), height = 200 }: { data: Record<string, unknown>[]; x: string; y: string; name: string; fmt?: (n: number) => string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id={`g-${y}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.22} />
            <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey={x} {...axis} minTickGap={24} />
        <YAxis {...axis} width={48} tickFormatter={(v) => fmt(Number(v))} allowDecimals={false} />
        <Tooltip content={<Tip fmt={fmt} />} cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} />
        <Area type="monotone" dataKey={y} name={name} stroke="var(--series-1)" strokeWidth={2} fill={`url(#g-${y})`} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Bars: one series, or up to 3 named series (categorical slots 1-3, fixed order) with a legend. */
export function Bars({ data, x, series, fmt = (n) => n.toLocaleString(), height = 200, layout = "horizontal" }: { data: Record<string, unknown>[]; x: string; series: { key: string; name: string }[]; fmt?: (n: number) => string; height?: number; layout?: "horizontal" | "vertical" }) {
  const v = layout === "vertical";
  return (
    <div>
      {series.length > 1 && (
        <div className="mb-2 flex gap-3 text-xs text-muted">
          {series.map((s, i) => (
            <span key={s.key} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: `var(--series-${i + 1})` }} />{s.name}</span>
          ))}
        </div>
      )}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout={v ? "vertical" : "horizontal"} margin={{ top: 4, right: 8, left: v ? 8 : -12, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={v} horizontal={!v} stroke="var(--grid)" />
          {v ? <XAxis type="number" {...axis} tickFormatter={(n) => fmt(Number(n))} /> : <XAxis dataKey={x} {...axis} minTickGap={16} />}
          {v ? <YAxis type="category" dataKey={x} {...axis} width={120} /> : <YAxis {...axis} width={48} tickFormatter={(n) => fmt(Number(n))} allowDecimals={false} />}
          <Tooltip content={<Tip fmt={fmt} />} cursor={{ fill: "var(--surface-2)" }} />
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={`var(--series-${i + 1})`} radius={v ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={28} stackId={undefined} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
