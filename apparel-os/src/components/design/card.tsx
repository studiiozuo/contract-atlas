"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { Check, Copy, Download, ExternalLink, Eye, FolderPlus, Link2, Pencil, RotateCcw, Send, ThumbsDown, ThumbsUp, Wand2, Sparkles, Loader2 } from "lucide-react";
import { Badge, StatusBadge, DemoBadge, cn } from "../ui";
import { usd, dateShort, ago } from "@/lib/format";
import type { DesignCardData } from "./types";
import type { useDesignActions } from "./actions";

const BUSY = ["queued", "generating", "processing", "quality_review"];

export function Thumb({ d, className }: { d: DesignCardData; className?: string }) {
  const src = d.version?.urls.front ?? d.version?.urls.back ?? d.version?.artworkUrl;
  return (
    <div className={cn("relative aspect-[5/6] overflow-hidden bg-surface-2", !d.version?.urls.front && d.version?.artworkUrl && "checker", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={d.name} loading="lazy" className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-muted">
          {BUSY.includes(d.status) ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
          {BUSY.includes(d.status) ? `${d.status.replace(/_/g, " ")}…` : "No artwork"}
        </div>
      )}
    </div>
  );
}

export function DesignCard({ d, selected, onSelect, onPreview, actions, role }: { d: DesignCardData; selected?: boolean; onSelect?: (v: boolean) => void; onPreview: () => void; actions: ReturnType<typeof useDesignActions>; role?: string }) {
  const canEdit = role !== "viewer";
  const pending = d.status === "pending_approval" || d.status === "revision_requested";
  const qc = d.version?.qc;
  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn("group flex flex-col overflow-hidden rounded-xl border bg-surface transition-shadow hover:shadow-lg", selected ? "border-info ring-2 ring-info/30" : "border-line")}>
      <div className="relative">
        <button onClick={onPreview} className="block w-full text-left" aria-label={`Preview ${d.name}`}>
          <Thumb d={d} />
        </button>
        {onSelect && (
          <button onClick={() => onSelect(!selected)} aria-label="Select" className={cn("absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-md border bg-surface/90 backdrop-blur transition-opacity", selected ? "border-info bg-info text-white opacity-100" : "border-line opacity-0 group-hover:opacity-100")}>
            {selected && <Check className="h-3.5 w-3.5" />}
          </button>
        )}
        <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
          <StatusBadge status={d.status} className="bg-surface/95 backdrop-blur dark:bg-surface/95" />
          {d.demo && <DemoBadge />}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="min-w-0">
          <Link href={`/designs/${d.id}`} className="line-clamp-1 font-semibold hover:underline">{d.name}</Link>
          <div className="truncate text-xs text-muted">{d.collectionName ?? "No collection"} · v{d.versionNumber ?? 1}</div>
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge tone={qc ? (qc.passed ? (qc.score >= 80 ? "green" : "amber") : "red") : "gray"}>QC {qc?.score ?? d.qualityScore ?? "—"}</Badge>
          <Badge tone={d.trendScore ? (d.trendScore >= 70 ? "green" : "blue") : "gray"}>Trend {d.trendScore ?? "—"}</Badge>
          <Badge tone={d.ipStatus === "clear" ? "green" : d.ipStatus === "flagged" ? "red" : "amber"}>IP {d.ipStatus}</Badge>
        </div>
        <dl className="grid grid-cols-3 gap-1 text-[11px]">
          <div><dt className="text-muted">Cost</dt><dd className="font-medium tabular-nums">{usd(d.economics.productionCost + d.economics.shippingCost)}{!d.economics.costVerified && <span title="Garment cost not verified against Tapstitch" className="text-warn">*</span>}</dd></div>
          <div><dt className="text-muted">Retail</dt><dd className="font-medium tabular-nums">{usd(d.economics.retailPrice)}</dd></div>
          <div><dt className="text-muted">Profit</dt><dd className={cn("font-medium tabular-nums", d.economics.contribution > 0 ? "text-ok" : "text-bad")}>{usd(d.economics.contribution)}</dd></div>
        </dl>
        <div className="truncate text-[11px] text-muted" title={d.garmentName}>{d.garmentName ?? "Garment —"}{d.garmentVerified === false && " (unverified)"}</div>
        <div className="flex justify-between text-[10px] text-muted"><span>Created {dateShort(d.createdAt)}</span><span>Updated {ago(d.updatedAt)}</span></div>
        <div className="mt-auto space-y-1.5 pt-1">
          {canEdit && pending && (
            <div className="grid grid-cols-3 gap-1">
              <button onClick={() => actions.open("approve", d)} className="flex items-center justify-center gap-1 rounded-lg bg-ok px-2 py-1.5 text-xs font-medium text-white hover:bg-green-700"><ThumbsUp className="h-3.5 w-3.5" />Approve</button>
              <button onClick={() => actions.open("revise", d)} className="flex items-center justify-center gap-1 rounded-lg bg-amber-100 px-2 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-200 dark:bg-amber-500/15 dark:text-amber-300"><RotateCcw className="h-3.5 w-3.5" />Revise</button>
              <button onClick={() => actions.open("reject", d)} className="flex items-center justify-center gap-1 rounded-lg bg-red-50 px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-400"><ThumbsDown className="h-3.5 w-3.5" />Reject</button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-0.5">
            <IconBtn icon={Eye} label="Preview" onClick={onPreview} />
            <IconBtn icon={ExternalLink} label="Open full page in new tab" href={`/designs/${d.id}/preview`} />
            <IconBtn icon={Copy} label="Copy preview link" onClick={() => actions.copyPreview(d)} />
            {canEdit && <IconBtn icon={Link2} label="Copy secure approval link" onClick={() => actions.copyApproval(d)} />}
            <IconBtn icon={Download} label="Download PNG" onClick={() => actions.download(d)} disabled={!d.version?.downloadUrl} />
            {canEdit && <IconBtn icon={Pencil} label="Edit prompt" onClick={() => actions.open("prompt", d)} />}
            {canEdit && <IconBtn icon={Wand2} label="Generate variations" onClick={() => actions.open("variations", d)} disabled={!d.version?.artworkUrl} />}
            {canEdit && <IconBtn icon={FolderPlus} label="Add to collection" onClick={() => actions.open("collection", d)} />}
            {canEdit && <IconBtn icon={Send} label={d.productId ? "Publish" : "Publish (after approval & mapping)"} onClick={() => actions.open("publish", d)} disabled={!d.productId || !["ready_to_publish", "published"].includes(d.status)} />}
            {canEdit && d.status === "failed" && <IconBtn icon={RotateCcw} label="Retry" onClick={() => actions.retry(d)} />}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function IconBtn({ icon: Icon, label, onClick, href, disabled }: { icon: React.ComponentType<{ className?: string }>; label: string; onClick?: () => void; href?: string; disabled?: boolean }) {
  const cls = cn("grid h-7 w-7 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg", disabled && "pointer-events-none opacity-35");
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" title={label} aria-label={label} className={cls}><Icon className="h-3.5 w-3.5" /></a>
  ) : (
    <button onClick={onClick} title={label} aria-label={label} disabled={disabled} className={cls}><Icon className="h-3.5 w-3.5" /></button>
  );
}
