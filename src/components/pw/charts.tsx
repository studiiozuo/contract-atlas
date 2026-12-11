"use client";
// Recharts wrappers. Palette validated (dark surface #0e0e16): emerald #10b981 + violet #8b5cf6 pass all six checks.
// Single-series charts use one hue and no legend; two-series charts have a legend; text stays in text tokens.
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const AXIS = { stroke: "#8d8da8", fontSize: 11, tickLine: false, axisLine: false } as const;
const TIP = { contentStyle: { background: "#151522", border: "1px solid #24243a", borderRadius: 8, fontSize: 12, color: "#ececf5" }, labelStyle: { color: "#8d8da8" }, cursor: { stroke: "#8d8da8", strokeDasharray: "3 3" } } as const;
const money = (v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}K` : v.toFixed(0)}`;

export function RevenueChart({ data, series, height = 220 }: { data: Record<string, string | number>[]; series: { key: string; label: string; color: "#10b981" | "#8b5cf6" }[]; height?: number }) {
  return (
    <div>
      {series.length > 1 && (
        <div className="mb-2 flex gap-4 text-[11.5px] text-pw-muted">
          {series.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: s.color }} />{s.label}</span>)}
        </div>
      )}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid stroke="#24243a" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="date" {...AXIS} tickFormatter={(d: string) => d.slice(5)} minTickGap={24} />
            <YAxis {...AXIS} tickFormatter={money} width={48} />
            <Tooltip {...TIP} formatter={(v, n) => [`$${Number(v).toFixed(2)}`, series.find((s) => s.key === n)?.label ?? String(n)]} />
            {series.map((s) => <Area key={s.key} type="linear" dataKey={s.key} stroke={s.color} strokeWidth={2} fill={`url(#g-${s.key})`} activeDot={{ r: 4, stroke: "#0e0e16", strokeWidth: 2 }} />)}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function HBars({ data, height, color = "#8b5cf6", format = "usd" }: { data: { label: string; value: number }[]; height?: number; color?: "#10b981" | "#8b5cf6"; format?: "usd" | "num" }) {
  const fmt = (v: number) => (format === "usd" ? `$${v.toFixed(2)}` : String(Math.round(v * 10) / 10));
  return (
    <div style={{ height: height ?? Math.max(120, data.length * 30) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 76, left: 0, bottom: 0 }} barCategoryGap={6}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" {...AXIS} width={120} />
          <Tooltip {...TIP} cursor={{ fill: "#151522" }} formatter={(v) => [fmt(Number(v)), ""]} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} label={{ position: "right", fill: "#ececf5", fontSize: 11, formatter: (v: unknown) => fmt(Number(v)) }}>
            {data.map((d) => <Cell key={d.label} fill={color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
