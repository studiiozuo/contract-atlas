"use client";
// Recharts wrappers. Palette: validated categorical slots (series-1 blue, series-2 orange, series-3 green),
// single y-axis, hover tooltips, legends only when there are 2+ series.
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const SERIES = ["#257de0", "#f47230", "#00b894"];
const axis = { tick: { fontSize: 11, fill: "#64748b" }, tickLine: false, axisLine: { stroke: "#e2e8f0" } } as const;
const tooltipStyle = { contentStyle: { borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 4px 12px rgba(15,23,42,.08)" }, labelStyle: { color: "#0f172a", fontWeight: 600 } };
const money = (v: number) => (v >= 1000 ? `$${Math.round(v / 100) / 10}k` : `$${v}`);

export function TrendChart({ data, xKey, series, height = 220, currency }: { data: Record<string, string | number>[]; xKey: string; series: { key: string; label: string }[]; height?: number; currency?: boolean }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="#eef2f6" vertical={false} />
          <XAxis dataKey={xKey} {...axis} tickFormatter={(v: string) => (v.length === 10 ? v.slice(5) : v)} minTickGap={16} />
          <YAxis {...axis} allowDecimals={false} width={44} tickFormatter={currency ? money : undefined} />
          <Tooltip {...tooltipStyle} formatter={(v) => (currency ? `$${Number(v).toLocaleString()}` : String(v))} />
          {series.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s, i) => (
            <Area key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={SERIES[i]} strokeWidth={2} fill={SERIES[i]} fillOpacity={0.08} dot={false} activeDot={{ r: 4 }} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Bars({ data, xKey, yKey, label, height = 220, currency, horizontal, colors }: { data: Record<string, string | number>[]; xKey: string; yKey: string; label: string; height?: number; currency?: boolean; horizontal?: boolean; colors?: string[] }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 6, right: 12, left: horizontal ? 8 : -8, bottom: 0 }} barCategoryGap={horizontal ? 4 : "20%"}>
          <CartesianGrid stroke="#eef2f6" vertical={!!horizontal} horizontal={!horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" {...axis} allowDecimals={false} tickFormatter={currency ? money : undefined} />
              <YAxis type="category" dataKey={xKey} {...axis} width={140} interval={0} tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} {...axis} minTickGap={8} />
              <YAxis {...axis} allowDecimals={false} width={44} tickFormatter={currency ? money : undefined} />
            </>
          )}
          <Tooltip {...tooltipStyle} cursor={{ fill: "rgba(37,125,224,.06)" }} formatter={(v) => [currency ? `$${Number(v).toLocaleString()}` : String(v), label]} />
          <Bar dataKey={yKey} name={label} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} fill={SERIES[0]} maxBarSize={36}>
            {colors && data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Simple segmented meter (e.g. budget used). Not color-alone: always shown with numbers. */
export function Meter({ value, max, warnAt = 0.8 }: { value: number; max: number; warnAt?: number }) {
  const r = max > 0 ? Math.min(1, value / max) : 0;
  const color = r >= 1 ? "bg-red-500" : r >= warnAt ? "bg-amber-500" : "bg-blue-600";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuenow={value} aria-valuemax={max} aria-valuemin={0}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(2, r * 100)}%` }} />
    </div>
  );
}
