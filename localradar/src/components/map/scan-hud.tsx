"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, CheckCircle2, Pencil, Radar, Square, X } from "lucide-react";
import { useStore, set, setUI } from "@/lib/store/store";
import { approvePending, cancelScan, rejectPending } from "@/lib/agents/orchestrator";
import { getCategory } from "@/lib/categories";
import { formatUsd } from "@/lib/pricing";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Progress } from "../ui/progress";

export function ScanHud() {
  const pending = useStore((s) => s.pending);
  const scan = useStore((s) => s.scan);
  const count = useStore((s) => s.businesses.length);
  const mode = useStore((s) => s.mode);
  const [dismissed, setDismissed] = useState<string>("");

  return (
    <div className="absolute left-2.5 top-16 z-20 w-[min(340px,calc(100%-4.5rem))]">
      <AnimatePresence mode="wait">
        {pending ? (
          <motion.div key="approval" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="glass rounded-xl border border-amber/40 p-3 shadow-2xl" role="dialog" aria-label="Approve scan" data-testid="approval-card">
            <div className="mb-2 flex items-center gap-2">
              <span className="grid size-6 place-items-center rounded-md bg-amber/15 text-amber">
                <AlertTriangle className="size-3.5" />
              </span>
              <div className="text-[13px] font-semibold">{pending.title}</div>
            </div>
            <dl className="grid grid-cols-[80px_1fr] gap-x-2 gap-y-1 text-[12px]">
              <dt className="text-muted">Location</dt>
              <dd data-testid="approval-location">{pending.params.locationLabel}</dd>
              <dt className="text-muted">Radius</dt>
              <dd>{pending.params.radiusMiles} mi</dd>
              <dt className="text-muted">Categories</dt>
              <dd className="flex flex-wrap gap-1">
                {pending.params.categoryIds.map((id) => {
                  const c = getCategory(id);
                  return (
                    <Badge key={id} variant={c?.method === "type" ? "blue" : "amber"}>
                      {c?.label} · {c?.method === "type" ? "place type" : "text search"}
                    </Badge>
                  );
                })}
                {pending.params.customKeywords.map((k) => (
                  <Badge key={k} variant="amber">
                    “{k}” · text search
                  </Badge>
                ))}
              </dd>
              {pending.filters && Object.keys(pending.filters).length > 0 && (
                <>
                  <dt className="text-muted">Filters</dt>
                  <dd className="text-[11.5px]">
                    {Object.entries(pending.filters)
                      .map(([k, v]) => `${k.replace(/([A-Z])/g, " $1").toLowerCase()}: ${String(v).replace("_", " ")}`)
                      .join(" · ")}
                  </dd>
                </>
              )}
              <dt className="text-muted">Requests</dt>
              <dd className="tabular">
                {pending.requests} · est. {formatUsd(pending.estimatedCost)} {mode === "demo" && <span className="text-amber">(simulated — demo makes no API calls)</span>}
              </dd>
            </dl>
            {pending.needsBudgetApproval && (
              <p className="mt-2 rounded-md bg-amber/10 px-2 py-1.5 text-[11.5px] text-amber" data-testid="budget-warning">
                Over budget: {pending.reason}. Approving allows this scan only.
              </p>
            )}
            <ul className="mt-2 space-y-0.5 text-[11px] text-muted">
              {pending.notes.map((n) => (
                <li key={n}>• {n}</li>
              ))}
            </ul>
            <div className="mt-3 flex gap-1.5">
              <Button size="sm" onClick={() => void approvePending()} data-testid="approve-scan" variant={pending.needsBudgetApproval ? "amber" : "default"}>
                <Check /> {pending.needsBudgetApproval ? "Approve over budget" : "Approve & scan"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  set({ params: pending.params });
                  rejectPending();
                  setUI({ leftOpen: true, mobileTab: "filters" });
                }}
              >
                <Pencil /> Edit
              </Button>
              <Button size="sm" variant="ghost" onClick={rejectPending} data-testid="reject-scan">
                Cancel
              </Button>
            </div>
          </motion.div>
        ) : scan.status === "running" ? (
          <motion.div key="running" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass rounded-xl border border-radar/40 p-3 shadow-xl" data-testid="scan-progress">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-2 text-[13px] font-semibold">
                <Radar className="size-4 animate-spin text-radar [animation-duration:2.6s]" /> Scanning {scan.params?.locationLabel}
              </span>
              <Button size="icon-sm" variant="ghost" onClick={cancelScan} aria-label="Stop scan">
                <Square />
              </Button>
            </div>
            <Progress value={scan.tilesTotal ? scan.tilesDone / scan.tilesTotal : 0} />
            <div className="mt-1.5 flex justify-between text-[11.5px] text-muted tabular">
              <span>
                Request {Math.min(scan.tilesDone + 1, scan.tilesTotal)} of {scan.tilesTotal}
              </span>
              <span className="text-fg">{count} found</span>
            </div>
            {scan.mode === "demo" && <p className="mt-1 text-[10.5px] text-amber">Demo scan — synthetic listings, simulated latency.</p>}
          </motion.div>
        ) : (scan.status === "done" || scan.status === "failed" || scan.status === "cancelled") && scan.summary && dismissed !== scan.id ? (
          <motion.div key={`done-${scan.id}`} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass rounded-xl border border-line p-3 shadow-xl" data-testid="scan-summary">
            <div className="mb-1.5 flex items-start justify-between gap-2">
              <span className="flex items-center gap-2 text-[13px] font-semibold">
                {scan.status === "done" ? <CheckCircle2 className="size-4 text-radar" /> : <AlertTriangle className="size-4 text-amber" />}
                {scan.status === "done" ? "Scan complete" : "Scan stopped"}
                {scan.mode === "demo" && <Badge variant="demo">DEMO</Badge>}
              </span>
              <Button size="icon-sm" variant="ghost" onClick={() => setDismissed(scan.id)} aria-label="Dismiss summary">
                <X />
              </Button>
            </div>
            <p className="text-[12px] leading-relaxed text-muted">{scan.summary}</p>
            {scan.cachedHits > 0 && <p className="mt-1 text-[11px] text-muted">{scan.cachedHits} request(s) served from the 10-minute duplicate-request cache (no charge).</p>}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
