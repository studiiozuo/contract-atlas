"use client";
import { useEffect, useState } from "react";
import { cn, usd, type S } from "./kit";

function useCountdown(deadline: string) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return { label: "—", urgent: false, over: false };
  const ms = new Date(deadline).getTime() - now;
  if (ms <= 0) return { label: "Deadline passed", urgent: true, over: true };
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return { label: d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`, urgent: d < 3, over: false };
}

function Metric({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "p" | "a" | "w" | "r" }) {
  return (
    <div className="min-w-0 px-3 py-2">
      <div className="truncate text-[10.5px] font-medium uppercase tracking-wider text-muted">{label}</div>
      <div className={cn("num truncate text-[19px] font-semibold leading-6 sm:text-[21px]", tone === "p" && "text-pos", tone === "a" && "text-accent", tone === "w" && "text-warn", tone === "r" && "text-neg")}>{value}</div>
      {sub && <div className="truncate text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function FundingHeader({ m }: { m: S["metrics"] }) {
  const cd = useCountdown(m.deadline);
  const target = Math.max(1, m.targetUsd);
  const recPct = Math.min(100, (m.received / target) * 100);
  const comPct = Math.min(100 - recPct, (Math.max(0, m.committed - m.received) / target) * 100);
  const nonEquity = m.byClass.filter((c) => c.capitalClass !== "equity" && (c.committed || c.received));
  return (
    <section aria-label="Funding status" className="border-b border-line bg-panel">
      <div className="grid grid-cols-3 divide-x divide-line/70 sm:grid-cols-7">
        <Metric label="Target" value={usd(m.targetUsd)} />
        <Metric label="Committed" value={usd(m.committed)} tone={m.committed ? "a" : undefined} sub="signed / written" />
        <Metric label="Received" value={usd(m.received)} tone={m.received ? "p" : undefined} sub="cleared funds" />
        <Metric label="Pipeline" value={usd(m.pipelineValue)} sub={m.pipelineDealsWithoutAmount ? `+${m.pipelineDealsWithoutAmount} unsized` : "active deals"} />
        <Metric label="Qualified" value={String(m.qualifiedLeads)} sub={`of ${m.totalLeads} leads`} />
        <Metric label="Meetings" value={String(m.meetings)} sub="booked or later" />
        <Metric label="To Dec 24" value={cd.label} tone={cd.over ? "r" : cd.urgent ? "w" : undefined} sub="11:59 PM PT" />
      </div>
      <div className="px-3 pb-2.5 pt-1">
        <div className="flex h-2 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-valuemin={0} aria-valuemax={m.targetUsd} aria-valuenow={m.committed} aria-label="Funding progress">
          <div className="bg-pos" style={{ width: `${recPct}%` }} title={`Received ${usd(m.received, false)}`} />
          <div className="bg-accent/70" style={{ width: `${comPct}%` }} title={`Committed, not yet received ${usd(m.committed - m.received, false)}`} />
        </div>
        <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-[11px] text-muted">
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-pos align-middle" />Received {Math.round((m.received / target) * 100)}%
            <span className="ml-3 mr-1 inline-block h-2 w-2 rounded-sm bg-accent/70 align-middle" />Committed {Math.round((m.committed / target) * 100)}%
          </span>
          {nonEquity.length > 0 && <span>Incl. non-equity: {nonEquity.map((c) => `${c.capitalClass.replace("_", " ")} ${usd(c.committed)}`).join(" · ")}</span>}
        </div>
      </div>
    </section>
  );
}
