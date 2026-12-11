"use client";
// Shared charts. Palette validated with the dataviz validator against the panel surface #111A2B
// (dark mode): received #1FA978 / expenses #C98A1E pass lightness band, CVD ΔE 9.3, normal ΔE 19.0, 3:1 contrast.
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const VIZ = { received: "#1FA978", expenses: "#C98A1E", net: "#338CED", grid: "#26354A", axis: "#8796AC", text: "#F4F7FA", surface: "#111A2B" };
const money = (v: number) => (Math.abs(v) >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${v.toFixed(v % 1 ? 2 : 0)}`);
const axis = { stroke: VIZ.grid, tick: { fill: VIZ.axis, fontSize: 11 }, tickLine: false };
const tip = { contentStyle: { background: "#0D1524", border: `1px solid ${VIZ.grid}`, borderRadius: 8, fontSize: 12, color: VIZ.text }, labelStyle: { color: VIZ.axis }, itemStyle: { color: VIZ.text } };

export interface FlowRow { period: string; received: number; expenses: number; net: number; cumulative_net: number }

/** Received cash vs operating expenses per period (two series → legend). */
export function CashFlowChart({ data, height = 240 }: { data: FlowRow[]; height?: number }) {
  if (!data.length) return <div className="grid place-items-center text-sm text-muted" style={{ height }}>No received payouts or expenses in this range yet.</div>;
  return (
    <div style={{ height }} role="img" aria-label="Received payouts versus expenses by period">
      <ResponsiveContainer>
        <BarChart data={data} barGap={2} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={VIZ.grid} strokeOpacity={0.5} vertical={false} />
          <XAxis dataKey="period" {...axis} />
          <YAxis {...axis} tickFormatter={money} width={52} />
          <Tooltip {...tip} cursor={{ fill: "rgba(135,150,172,0.08)" }} formatter={(v) => `$${Number(v).toFixed(2)}`} />
          <Legend wrapperStyle={{ fontSize: 12, color: VIZ.axis }} iconType="square" />
          <Bar dataKey="received" name="Received (cash)" fill={VIZ.received} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="expenses" name="Expenses" fill={VIZ.expenses} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Cumulative realized net (one series → no legend; titled by the card). */
export function NetLineChart({ data, height = 180 }: { data: FlowRow[]; height?: number }) {
  if (!data.length) return <div className="grid place-items-center text-sm text-muted" style={{ height }}>No data yet.</div>;
  return (
    <div style={{ height }} role="img" aria-label="Cumulative realized net">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke={VIZ.grid} strokeOpacity={0.5} vertical={false} />
          <XAxis dataKey="period" {...axis} />
          <YAxis {...axis} tickFormatter={money} width={52} />
          <Tooltip {...tip} cursor={{ stroke: VIZ.axis, strokeDasharray: "3 3" }} formatter={(v) => `$${Number(v).toFixed(2)}`} />
          <Line type="monotone" dataKey="cumulative_net" name="Cumulative net" stroke={VIZ.net} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: VIZ.surface }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Accessible table view for any flow series. */
export function FlowTable({ data }: { data: FlowRow[] }) {
  return (
    <details className="mt-2 text-xs text-muted">
      <summary className="cursor-pointer select-none">Table view</summary>
      <table className="num mt-2 w-full text-right">
        <thead><tr><th className="text-left">Period</th><th>Received</th><th>Expenses</th><th>Net</th><th>Cumulative</th></tr></thead>
        <tbody>{data.map((r) => <tr key={r.period}><td className="text-left">{r.period}</td><td>{r.received.toFixed(2)}</td><td>{r.expenses.toFixed(4)}</td><td>{r.net.toFixed(2)}</td><td>{r.cumulative_net.toFixed(2)}</td></tr>)}</tbody>
      </table>
    </details>
  );
}
