"use client";
// Revenue simulator — FORECAST ONLY. Uses the same pure simulateRevenue() as the server.
import { useMemo, useState } from "react";
import { simulateRevenue, type SimulatorInput } from "@/lib/pw/finance";
import { Kpi, Tag, usd } from "./ui";

const FIELDS: { key: keyof SimulatorInput; label: string; min: number; max: number; step: number; fmt?: (n: number) => string }[] = [
  { key: "activeAgents", label: "Active agents", min: 1, max: 40, step: 1 },
  { key: "projectsPerAgentPerMonth", label: "Projects per agent / month", min: 0, max: 30, step: 1 },
  { key: "avgProjectPriceUsd", label: "Average project price", min: 25, max: 5000, step: 25, fmt: (n) => usd(n) },
  { key: "conversionRate", label: "Proposal conversion rate", min: 0, max: 0.6, step: 0.01, fmt: (n) => `${Math.round(n * 100)}%` },
  { key: "proposalsPerMonth", label: "Proposals / month", min: 0, max: 500, step: 5 },
  { key: "monthlyOpexUsd", label: "Operating expenses / month", min: 0, max: 5000, step: 10, fmt: (n) => usd(n) },
  { key: "marketplaceFeePct", label: "Blended marketplace fee", min: 0, max: 0.3, step: 0.01, fmt: (n) => `${Math.round(n * 100)}%` },
  { key: "apiCostPerProjectUsd", label: "API cost / project", min: 0, max: 50, step: 0.5, fmt: (n) => usd(n) },
  { key: "humanReviewCapacityPerMonth", label: "Human review capacity (projects / month)", min: 0, max: 400, step: 1 },
];

export function RevenueSimulator({ initial }: { initial: SimulatorInput }) {
  const [v, setV] = useState(initial);
  const r = useMemo(() => simulateRevenue(v), [v]);
  return (
    <div className="rounded-xl border-2 border-dashed border-pw-cyan/40 bg-pw-cyan/5 p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Tag tone="cyan">Forecast</Tag>
        <span className="font-display text-[14px] font-semibold">{r.label}</span>
      </div>
      <div className="grid gap-x-6 gap-y-3 md:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="block text-[12px]">
            <span className="flex justify-between text-pw-muted"><span>{f.label}</span><span className="tabular-nums text-pw-fg">{f.fmt ? f.fmt(v[f.key]) : v[f.key]}</span></span>
            <input type="range" min={f.min} max={f.max} step={f.step} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: Number(e.target.value) })} className="mt-1 w-full accent-[#22d3ee]" />
          </label>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-5">
        <Kpi label="Projects / month (forecast)" value={r.projects} tone="cyan" />
        <Kpi label="Gross / month (forecast)" value={usd(r.gross)} tone="cyan" />
        <Kpi label="Fees + API (forecast)" value={usd(r.fees + r.api)} />
        <Kpi label="Net / month (forecast)" value={usd(r.net)} tone={r.net >= 0 ? "cyan" : "red"} />
        <Kpi label="Per day (forecast)" value={usd(r.perDay)} tone="cyan" />
      </div>
      <div className="mt-2 text-[12px] text-pw-muted">Limiting factor: <span className="font-semibold text-pw-amber">{r.bottleneck}</span>. Forecasts are not revenue and never feed headquarters levels, XP or KPIs.</div>
    </div>
  );
}
