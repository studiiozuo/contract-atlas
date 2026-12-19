"use client";
// Recharts wrappers on PixelSpun OS chart tokens. Validated on the #14171C card surface:
// success #68D5A0 (series 1) + accent #A5B4FC (series 2) are distinguishable in hue and lightness.
// Single-series charts use one hue and no legend; two-series charts have a legend; text stays in text tokens.
// Legacy callers pass the old literals (#10b981 emerald, #8b5cf6 violet); they map onto the OS palette.
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chart, color } from "@/components/os/tokens";

type LegacyColor = "#10b981" | "#8b5cf6";
export type SeriesColor = LegacyColor | typeof color.success | typeof color.accent | typeof color.info;
const resolve = (c: SeriesColor) => (c === "#10b981" ? color.success : c === "#8b5cf6" ? color.accent : c);

const AXIS = { stroke: chart.axis, fontSize: 11, tickLine: false, axisLine: false } as const;
export const TIP = {
  contentStyle: { background: chart.tooltipBg, border: `1px solid ${chart.tooltipBorder}`, borderRadius: 12, fontSize: 12, color: color.text, backdropFilter: "blur(12px)", boxShadow: "0 12px 32px -8px rgba(0,0,0,.7)" },
  labelStyle: { color: color.text2 },
  cursor: { stroke: color.text2, strokeDasharray: "3 3" },
} as const;
const money = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v) >= 1000 ? `${(Math.abs(v) / 1000).toFixed(1)}K` : Math.abs(v).toFixed(0)}`;

export function RevenueChart({ data, series, height = 220 }: { data: Record<string, string | number>[]; series: { key: string; label: string; color: SeriesColor }[]; height?: number }) {
  const ss = series.map((s) => ({ ...s, color: resolve(s.color) }));
  return (
    <div>
      {ss.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-4 text-[12px] text-pw-muted">
          {ss.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: s.color }} />{s.label}</span>)}
        </div>
      )}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
            <defs>
              {ss.map((s) => (
                <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid stroke={chart.grid} strokeDasharray="2 6" vertical={false} />
            <XAxis dataKey="date" {...AXIS} tickFormatter={(d: string) => d.slice(5)} minTickGap={24} />
            <YAxis {...AXIS} tickFormatter={money} width={48} />
            <Tooltip {...TIP} formatter={(v, n) => [`${Number(v) < 0 ? "-" : ""}$${Math.abs(Number(v)).toFixed(2)}`, ss.find((s) => s.key === n)?.label ?? String(n)]} />
            {ss.map((s) => <Area key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={1.75} fill={`url(#g-${s.key})`} activeDot={{ r: 4, stroke: color.bg2, strokeWidth: 2 }} animationDuration={350} />)}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function HBars({ data, height, color: c = "#8b5cf6", format = "usd" }: { data: { label: string; value: number }[]; height?: number; color?: SeriesColor; format?: "usd" | "num" }) {
  const fill = resolve(c);
  const fmt = (v: number) => (format === "usd" ? `$${v.toFixed(2)}` : String(Math.round(v * 10) / 10));
  return (
    <div style={{ height: height ?? Math.max(120, data.length * 30) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 76, left: 0, bottom: 0 }} barCategoryGap={6}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" {...AXIS} width={120} />
          <Tooltip {...TIP} cursor={{ fill: "rgba(255,255,255,0.03)" }} formatter={(v) => [fmt(Number(v)), ""]} />
          <Bar dataKey="value" radius={[0, 6, 6, 0]} animationDuration={350} label={{ position: "right", fill: color.text, fontSize: 11, formatter: (v: unknown) => fmt(Number(v)) }}>
            {data.map((d) => <Cell key={d.label} fill={fill} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
