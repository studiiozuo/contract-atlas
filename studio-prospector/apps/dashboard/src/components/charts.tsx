"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";

// Single-series charts use the orange signal colour; a second series is neutral context.
// Every chart has a hover tooltip and a table view.

function ViewToggle({ view, setView }: { view: "chart" | "table"; setView: (v: "chart" | "table") => void }) {
  return (
    <div role="group" aria-label="View" className="inline-flex rounded-md border p-0.5 text-xs">
      {(["chart", "table"] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => setView(v)}
          className={cn("rounded px-2 py-0.5 capitalize text-muted-foreground", view === v && "bg-muted font-medium text-foreground")}
        >
          {v}
        </button>
      ))}
    </div>
  );
}

function TipBox({ title, rows }: { title: string; rows: { label: string; value: string; swatch?: string }[] }) {
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <div className="mb-1 font-medium">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2">
          {r.swatch && <span aria-hidden className="size-2 rounded-sm" style={{ background: r.swatch }} />}
          <span className="text-muted-foreground">{r.label}</span>
          <span className="tabular ml-auto pl-3 font-medium">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

const axis = { stroke: "var(--muted-foreground)", fontSize: 12, tickLine: false, axisLine: false } as const;

export function FunnelChart({ data }: { data: { stage: string; count: number }[] }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const rows = data.map((d, i) => ({
    ...d,
    ofPrev: i === 0 ? null : data[i - 1]!.count ? d.count / data[i - 1]!.count : null,
  }));
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <ViewToggle view={view} setView={setView} />
      </div>
      {view === "chart" ? (
        <div className="h-64" role="img" aria-label={`Funnel: ${data.map((d) => `${d.stage} ${d.count}`).join(", ")}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap={6}>
              <CartesianGrid horizontal={false} stroke="var(--grid)" />
              <XAxis type="number" allowDecimals={false} {...axis} />
              <YAxis type="category" dataKey="stage" width={84} {...axis} tick={{ fill: "var(--foreground)", fontSize: 12 }} />
              <Tooltip
                cursor={{ fill: "var(--muted)" }}
                content={({ active, payload }) => {
                  const p = active && payload?.[0]?.payload as (typeof rows)[number] | undefined;
                  if (!p) return null;
                  return (
                    <TipBox
                      title={p.stage}
                      rows={[
                        { label: "Leads", value: String(p.count) },
                        ...(p.ofPrev === null ? [] : [{ label: "Of previous step", value: `${Math.round(p.ofPrev * 100)}%` }]),
                      ]}
                    />
                  );
                }}
              />
              <Bar dataKey="count" fill="var(--chart-1)" radius={[0, 4, 4, 0]} maxBarSize={26} isAnimationActive={false}>
                <LabelList dataKey="count" position="right" className="tabular" fill="var(--foreground)" fontSize={12} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <DataTable
          head={["Stage", "Leads", "Of previous step"]}
          rows={rows.map((r) => [r.stage, String(r.count), r.ofPrev === null ? "—" : `${Math.round(r.ofPrev * 100)}%`])}
        />
      )}
    </div>
  );
}

export function LeadsOverTime({ data }: { data: { week: string; found: number; qualified: number }[] }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const rows = data.map((d) => ({ ...d, other: d.found - d.qualified }));
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-chart-1" />Qualified</span>
          <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm bg-chart-4" />Other leads found</span>
        </div>
        <ViewToggle view={view} setView={setView} />
      </div>
      {view === "chart" ? (
        <div className="h-64" role="img" aria-label="Leads found per week over the last 12 weeks">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: -20 }} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="week" {...axis} interval="preserveStartEnd" minTickGap={12} />
              <YAxis allowDecimals={false} {...axis} />
              <Tooltip
                cursor={{ fill: "var(--muted)" }}
                content={({ active, payload }) => {
                  const p = active && payload?.[0]?.payload as (typeof rows)[number] | undefined;
                  if (!p) return null;
                  return (
                    <TipBox
                      title={`Week of ${p.week}`}
                      rows={[
                        { label: "Found", value: String(p.found) },
                        { label: "Qualified", value: String(p.qualified), swatch: "var(--chart-1)" },
                      ]}
                    />
                  );
                }}
              />
              {/* The 2px surface-coloured stroke separates the stacked segments. */}
              <Bar dataKey="qualified" stackId="w" fill="var(--chart-1)" stroke="var(--card)" strokeWidth={2} isAnimationActive={false} />
              <Bar dataKey="other" stackId="w" fill="var(--chart-4)" stroke="var(--card)" strokeWidth={2} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <DataTable head={["Week of", "Found", "Qualified"]} rows={rows.map((r) => [r.week, String(r.found), String(r.qualified)])} />
      )}
    </div>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="max-h-64 overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            {head.map((h, i) => <th key={h} className={cn("py-1.5 font-medium", i > 0 && "text-right")}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b last:border-0">
              {r.map((c, i) => <td key={i} className={cn("py-1.5", i > 0 && "tabular text-right")}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
