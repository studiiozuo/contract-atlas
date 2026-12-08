"use client";
// Chart components (Recharts). Colors come from CSS tokens so light/dark are each tuned, not flipped.
// Single-series charts use one hue; the scatter uses at most two categorical slots + a legend.
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
  Area,
  AreaChart,
  ReferenceLine,
} from "recharts";
import { useRouter } from "next/navigation";
import { money } from "@/lib/format";

const AXIS = { stroke: "var(--muted)", fontSize: 10, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  contentStyle: { background: "var(--panel)", border: "1px solid var(--border)", borderRadius: 4, fontSize: 11, color: "var(--text)" },
  labelStyle: { color: "var(--muted)" },
  itemStyle: { color: "var(--text)" },
  cursor: { fill: "color-mix(in srgb, var(--accent) 8%, transparent)" },
};
const compact = (v: number) => money(v, true);

export function HBar({ data, height = 220, valueFormat = "count" }: { data: { name: string; value: number }[]; height?: number; valueFormat?: "count" | "money" }) {
  const fmt = valueFormat === "money" ? compact : (v: number) => String(v);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 4, right: 30, top: 4, bottom: 4 }} barCategoryGap={4}>
        <CartesianGrid horizontal={false} stroke="var(--grid)" />
        <XAxis type="number" {...AXIS} tickFormatter={fmt} />
        <YAxis type="category" dataKey="name" {...AXIS} width={120} />
        <Tooltip {...tooltipStyle} formatter={(v) => fmt(Number(v))} />
        <Bar dataKey="value" name={valueFormat === "money" ? "Amount" : "Count"} fill="var(--series-1)" radius={[0, 4, 4, 0]} label={{ position: "right", fill: "var(--muted)", fontSize: 10, formatter: (v: unknown) => fmt(Number(v)) }} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function VBar({ data, height = 220, valueFormat = "money", forecastKey }: { data: { name: string; value: number; forecast?: boolean }[]; height?: number; valueFormat?: "count" | "money"; forecastKey?: boolean }) {
  const fmt = valueFormat === "money" ? compact : (v: number) => String(v);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: 4, right: 4, top: 8, bottom: 4 }} barCategoryGap={6}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="name" {...AXIS} />
        <YAxis {...AXIS} tickFormatter={fmt} width={56} />
        <Tooltip {...tooltipStyle} formatter={(v, _n, p) => [fmt(Number(v)), (p?.payload as { forecast?: boolean })?.forecast ? "Prediction" : "Actual"]} />
        <Bar dataKey="value" radius={[4, 4, 0, 0]}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.forecast && forecastKey ? "transparent" : "var(--series-1)"} stroke="var(--series-1)" strokeDasharray={d.forecast ? "4 3" : undefined} strokeWidth={d.forecast ? 1.5 : 0} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface ScatterPoint {
  id: string;
  title: string;
  peakWC: number;
  profit: number;
  score: number;
  actionable: boolean;
}

export function ProfitVsCapital({ points, height = 260, cashLine }: { points: ScatterPoint[]; height?: number; cashLine?: number }) {
  const router = useRouter();
  const act = points.filter((p) => p.actionable);
  const other = points.filter((p) => !p.actionable);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ScatterChart margin={{ left: 4, right: 12, top: 8, bottom: 16 }}>
        <CartesianGrid stroke="var(--grid)" />
        <XAxis type="number" dataKey="peakWC" name="Peak working capital" {...AXIS} tickFormatter={compact} label={{ value: "Peak working capital →", position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 10 }} />
        <YAxis type="number" dataKey="profit" name="Est. contribution profit" {...AXIS} tickFormatter={compact} width={56} />
        <ZAxis type="number" dataKey="score" range={[60, 260]} name="Score" />
        {cashLine ? <ReferenceLine x={cashLine} stroke="var(--warn)" strokeDasharray="4 3" label={{ value: "Available cash", fill: "var(--warn)", fontSize: 10, position: "insideTopRight" }} /> : null}
        <ReferenceLine y={0} stroke="var(--muted)" />
        <Tooltip
          {...tooltipStyle}
          content={({ payload }) => {
            const p = payload?.[0]?.payload as ScatterPoint | undefined;
            if (!p) return null;
            return (
              <div className="rounded border border-line bg-panel px-2 py-1.5 text-[11px]">
                <div className="mb-0.5 max-w-64 font-medium">{p.title}</div>
                <div className="text-muted">Profit {money(p.profit)} · Peak capital {money(p.peakWC)} · Score {Math.round(p.score)}</div>
              </div>
            );
          }}
        />
        <Legend wrapperStyle={{ fontSize: 10.5, color: "var(--muted)" }} verticalAlign="top" height={20} />
        <Scatter name="Actionable" data={act} fill="var(--series-1)" stroke="var(--panel)" strokeWidth={2} onClick={(d) => router.push(`/opportunities/${(d as unknown as ScatterPoint).id}`)} cursor="pointer" />
        <Scatter name="Gated / not verified" data={other} fill="var(--series-2)" stroke="var(--panel)" strokeWidth={2} onClick={(d) => router.push(`/opportunities/${(d as unknown as ScatterPoint).id}`)} cursor="pointer" />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

export function CashFlowChart({ data, height = 200 }: { data: { month: number; cumulative: number; net: number }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="month" {...AXIS} tickFormatter={(m) => `M${m}`} />
        <YAxis {...AXIS} tickFormatter={compact} width={56} />
        <ReferenceLine y={0} stroke="var(--muted)" />
        <Tooltip {...tooltipStyle} labelFormatter={(m) => `Month ${m}`} formatter={(v) => money(Number(v))} />
        <Area type="stepAfter" dataKey="cumulative" name="Cumulative cash" stroke="var(--series-1)" strokeWidth={2} fill="var(--series-1)" fillOpacity={0.12} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
