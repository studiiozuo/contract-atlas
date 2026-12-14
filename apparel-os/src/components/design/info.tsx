"use client";
import { CheckCircle2, XCircle, ShieldCheck, ShieldAlert } from "lucide-react";
import { Badge, StatusBadge, cn } from "../ui";
import { usd, dateShort, ago } from "@/lib/format";
import type { DesignDetailData, VersionView } from "./types";

export function QcPanel({ v }: { v?: VersionView }) {
  const qc = v?.qc;
  if (!qc) return <p className="text-xs text-muted">{v?.status === "failed" ? `Generation failed: ${v.error ?? "unknown error"}` : "Quality inspection runs after the artwork renders."}</p>;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className={cn("text-2xl font-semibold tabular-nums", qc.passed ? (qc.score >= 80 ? "text-ok" : "text-warn") : "text-bad")}>{qc.score}</div>
        <div className="text-xs text-muted">/100 · {qc.passed ? "all mandatory print checks passed" : "mandatory check failed"}<br />{qc.width}×{qc.height}px · {qc.dpi ?? "?"} DPI · {qc.printInches.w}″×{qc.printInches.h}″ · {qc.transparentPct}% transparent</div>
      </div>
      <ul className="space-y-1">
        {qc.checks.map((c) => (
          <li key={c.id} className="flex gap-2 text-xs">
            {c.passed ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" /> : <XCircle className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", c.mandatory ? "text-bad" : "text-warn")} />}
            <span><span className="font-medium">{c.label}</span>{c.mandatory && <span className="text-muted"> · required</span>} — <span className="text-muted">{c.detail}</span></span>
          </li>
        ))}
      </ul>
      <div className={cn("flex gap-2 rounded-lg p-2 text-xs", qc.ip.status === "clear" ? "bg-green-50 dark:bg-green-500/10" : qc.ip.status === "flagged" ? "bg-red-50 dark:bg-red-500/10" : "bg-amber-50 dark:bg-amber-500/10")}>
        {qc.ip.status === "clear" ? <ShieldCheck className="h-4 w-4 shrink-0 text-ok" /> : <ShieldAlert className="h-4 w-4 shrink-0 text-warn" />}
        <div><span className="font-medium">IP screen: {qc.ip.status}.</span> {qc.ip.note}{qc.ip.hits.length > 0 && ` Matches: ${qc.ip.hits.join(", ")}.`}</div>
      </div>
    </div>
  );
}

export function EconomicsPanel({ d }: { d: DesignDetailData["design"] }) {
  const e = d.economics;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
      <dt className="text-muted">Production</dt><dd className="text-right tabular-nums">{usd(e.productionCost)}</dd>
      <dt className="text-muted">Shipping</dt><dd className="text-right tabular-nums">{usd(e.shippingCost)}</dd>
      <dt className="text-muted">Fees ({e.feesPct}%)</dt><dd className="text-right tabular-nums">{usd((e.retailPrice * e.feesPct) / 100)}</dd>
      <dt className="text-muted">Retail price</dt><dd className="text-right font-medium tabular-nums">{usd(e.retailPrice)}</dd>
      <dt className="font-medium">Contribution</dt><dd className={cn("text-right font-semibold tabular-nums", e.contribution > 0 ? "text-ok" : "text-bad")}>{usd(e.contribution)}</dd>
      {!e.costVerified && <dd className="col-span-2 text-[11px] text-warn">Costs come from an unverified garment template — verify the garment against Tapstitch.</dd>}
    </dl>
  );
}

export function SpecsPanel({ data, v }: { data: DesignDetailData; v?: VersionView }) {
  const c = v?.concept;
  const rows: [string, React.ReactNode][] = [
    ["Status", <StatusBadge key="s" status={data.design.status} />],
    ["Version", `v${v?.number ?? "—"}${v?.locked ? " · locked" : ""}${v?.id === data.design.approvedVersionId ? " · approved" : ""}`],
    ["Style", c?.style.replace(/_/g, " ")],
    ["Placement", c?.placement],
    ["Garment", `${data.garment?.name ?? data.design.garmentName ?? "—"}${data.garment && !data.garment.verified ? " (unverified)" : ""}`],
    ["Inks", c && <span key="i" className="inline-flex gap-1">{c.palette.map((h) => <span key={h} title={h} className="h-3.5 w-3.5 rounded-sm border border-line" style={{ background: h }} />)}</span>],
    ["Designed for", c && <span key="g" className="inline-flex items-center gap-1"><span className="h-3.5 w-3.5 rounded-sm border border-line" style={{ background: c.targetGarmentColor }} />{c.targetGarmentColor}</span>],
    ["Collection", data.design.collectionName ?? "—"],
    ["Trend", data.design.trendTitle ? `${data.design.trendTitle} (${data.design.trendScore})` : "—"],
    ["Source", v?.source === "procedural" ? "Procedural vector engine" : v?.source],
    ["Created", `${dateShort(data.design.createdAt)} by ${data.design.createdBy}`],
    ["Updated", ago(data.design.updatedAt)],
  ];
  return (
    <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-1.5 text-xs">
      {rows.map(([k, val]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 truncate capitalize-first">{val ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function HistoryPanel({ data }: { data: DesignDetailData }) {
  if (!data.approvals.length) return <p className="text-xs text-muted">No decisions yet.</p>;
  return (
    <ol className="space-y-2">
      {data.approvals.map((a) => (
        <li key={a.id} className="text-xs">
          <div className="flex items-center gap-1.5">
            <Badge tone={a.decision === "approved" ? "green" : a.decision === "rejected" ? "red" : "amber"}>{a.decision.replace("_", " ")}</Badge>
            <span className="text-muted">v{data.versions.find((v) => v.id === a.versionId)?.number ?? "?"} · {a.actor} · {a.via} · {ago(a.at)}</span>
          </div>
          {a.note && <div className="mt-0.5 text-muted">“{a.note}”</div>}
        </li>
      ))}
    </ol>
  );
}
