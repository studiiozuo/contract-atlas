"use client";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CATEGORICAL, CHROME } from "@/lib/theme";
import { Table, Tabs } from "./ui";

const tooltipStyle = {
  contentStyle: { background: "#1b1f24", border: "1px solid #30363d", borderRadius: 8, fontSize: 12, color: CHROME.ink },
  labelStyle: { color: CHROME.ink, fontWeight: 600 },
  itemStyle: { color: CHROME.ink },
  cursor: { fill: "rgba(255,255,255,0.04)" },
};

const axisProps = { stroke: CHROME.axis, tick: { fill: CHROME.ink2, fontSize: 11 }, tickLine: false };

/** Chart + table toggle, so every chart has an accessible table view. */
export function ChartFrame({ chart, table, height = 260 }: { chart: ReactNode; table: ReactNode; height?: number }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <Tabs value={view} onChange={setView} options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />
      </div>
      {view === "chart" ? <div style={{ height }}>{chart}</div> : <div style={{ maxHeight: height + 40, overflow: "auto" }}>{table}</div>}
    </div>
  );
}

/** One series, horizontal bars: magnitude by named item. Single series → no legend; values labelled at bar ends. */
export function HBars({
  data, color = CATEGORICAL[0], format = (v: number) => v.toLocaleString(), height, valueLabel = "Value", colorBy,
}: {
  data: { name: string; value: number }[]; color?: string; format?: (v: number) => string; height?: number; valueLabel?: string;
  colorBy?: (name: string) => string;
}) {
  const h = height ?? Math.max(120, data.length * 26 + 30);
  return (
    <ChartFrame
      height={h}
      chart={
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 48, top: 4, bottom: 4 }} barCategoryGap={4}>
            <CartesianGrid horizontal={false} stroke={CHROME.grid} />
            <XAxis type="number" {...axisProps} tickFormatter={(v) => format(Number(v))} />
            <YAxis type="category" dataKey="name" {...axisProps} width={170} interval={0} />
            <Tooltip {...tooltipStyle} formatter={(v) => [format(Number(v)), valueLabel]} />
            <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={16} label={{ position: "right", fill: CHROME.ink2, fontSize: 11, formatter: (v: unknown) => format(Number(v)) }}>
              {data.map((d) => (
                <Cell key={d.name} fill={colorBy ? colorBy(d.name) : color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      }
      table={
        <Table>
          <thead>
            <tr><th>Item</th><th className="text-right">{valueLabel}</th></tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.name}><td>{d.name}</td><td className="tabular text-right">{format(d.value)}</td></tr>
            ))}
          </tbody>
        </Table>
      }
    />
  );
}

/** Grouped vertical bars, ≤ 3 series in fixed palette order, with legend. One y-axis only. */
export function GroupedBars({
  data, series, format = (v: number) => v.toLocaleString(), height = 260,
}: { data: Record<string, string | number>[]; series: { key: string; label: string }[]; format?: (v: number) => string; height?: number }) {
  return (
    <ChartFrame
      height={height}
      chart={
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: 8, right: 8, top: 8, bottom: 4 }} barGap={2}>
            <CartesianGrid vertical={false} stroke={CHROME.grid} />
            <XAxis dataKey="name" {...axisProps} />
            <YAxis {...axisProps} tickFormatter={(v) => format(Number(v))} width={70} />
            <Tooltip {...tooltipStyle} formatter={(v, n) => [format(Number(v)), String(n)]} />
            <Legend wrapperStyle={{ fontSize: 12, color: CHROME.ink2 }} iconType="square" />
            {series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={CATEGORICAL[i]} radius={[4, 4, 0, 0]} maxBarSize={36} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      }
      table={
        <Table>
          <thead>
            <tr><th>Item</th>{series.map((s) => <th key={s.key} className="text-right">{s.label}</th>)}</tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={String(d.name)}>
                <td>{d.name}</td>
                {series.map((s) => <td key={s.key} className="tabular text-right">{format(Number(d[s.key]))}</td>)}
              </tr>
            ))}
          </tbody>
        </Table>
      }
    />
  );
}
