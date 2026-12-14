"use client";
import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Download, Eye, FolderPlus, History, Link2, Pencil, RefreshCcw, Send, Upload, Sparkles, ThumbsDown, ThumbsUp, Wand2 } from "lucide-react";
import { useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, DemoBadge, Notice, Skeleton, StatusBadge } from "@/components/ui";
import { useDesignActions } from "@/components/design/actions";
import { QcPanel, EconomicsPanel, SpecsPanel, HistoryPanel } from "@/components/design/info";
import { ActivityFeed } from "@/components/feed";
import { ArtworkImportModal } from "@/components/design/import-artwork";
import type { DesignDetailData } from "@/components/design/types";
import { ago } from "@/lib/format";

export default function DesignPage({ params }: { params: Promise<{ designId: string }> }) {
  const { designId } = use(params);
  const q = useApi<DesignDetailData>(`/api/designs/${designId}`, { refetchInterval: (qq) => (["queued", "generating", "processing", "quality_review", "publishing"].includes(qq.state.data?.design.status ?? "") ? 2500 : 15_000) });
  const me = useApi<{ user: { role: string } | null }>("/api/auth/me");
  const role = me.data?.user?.role;
  const a = useDesignActions({ role });
  const [importOpen, setImportOpen] = useState(false);
  if (q.error) return <Notice tone="red" title="Design not found">{q.error.message}</Notice>;
  if (!q.data) return <Skeleton className="h-[70vh]" />;
  const data = q.data;
  const d = data.design;
  const v = data.versions.find((x) => x.id === d.currentVersionId) ?? data.versions.at(-1);
  const canEdit = role === "owner" || role === "editor";
  const awaiting = ["pending_approval", "revision_requested", "rejected"].includes(d.status) && v?.status === "ready";
  const target = { ...d, version: v };
  const busy = ["queued", "generating", "processing", "quality_review"].includes(d.status);
  return (
    <>
      <Link href="/approvals" className="mb-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="h-3 w-3" />Design Approval Center</Link>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">{d.name}</h1>
        <StatusBadge status={d.status} />
        <Badge>v{v?.number ?? "—"} of {data.versions.length}</Badge>
        {d.approvedVersionId && <Badge tone="green">approved v{data.versions.find((x) => x.id === d.approvedVersionId)?.number}</Badge>}
        {d.demo && <DemoBadge />}
        <span className="text-xs text-muted">updated {ago(d.updatedAt)}</span>
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        <Link href={`/designs/${d.id}/preview`}><Button size="sm" variant="outline"><Eye className="h-3.5 w-3.5" />Full preview</Button></Link>
        <Link href={`/designs/${d.id}/versions`}><Button size="sm" variant="outline"><History className="h-3.5 w-3.5" />Versions</Button></Link>
        {canEdit && awaiting && <Button size="sm" variant="success" onClick={() => a.open("approve", target)}><ThumbsUp className="h-3.5 w-3.5" />Approve</Button>}
        {canEdit && awaiting && <Button size="sm" variant="outline" onClick={() => a.open("revise", target)}><Wand2 className="h-3.5 w-3.5" />Request Revision</Button>}
        {canEdit && awaiting && d.status !== "rejected" && <Button size="sm" variant="ghost" onClick={() => a.open("reject", target)}><ThumbsDown className="h-3.5 w-3.5" />Reject</Button>}
        {canEdit && <Button size="sm" variant="ghost" onClick={() => a.open("prompt", target)}><Pencil className="h-3.5 w-3.5" />Edit Prompt</Button>}
        {canEdit && <Button size="sm" variant="ghost" onClick={() => a.open("variations", target)}><Sparkles className="h-3.5 w-3.5" />Variations</Button>}
        {canEdit && <Button size="sm" variant="ghost" onClick={() => a.open("collection", target)}><FolderPlus className="h-3.5 w-3.5" />Collection</Button>}
        {canEdit && d.approvedVersionId && <Button size="sm" variant="primary" onClick={() => a.open("publish", target)}><Send className="h-3.5 w-3.5" />Publish</Button>}
        <Button size="sm" variant="ghost" onClick={() => a.copyPreview(target)}><Copy className="h-3.5 w-3.5" />Preview link</Button>
        {canEdit && <Button size="sm" variant="ghost" onClick={() => a.copyApproval(target)}><Link2 className="h-3.5 w-3.5" />Approval link</Button>}
        <Button size="sm" variant="ghost" disabled={!v?.downloadUrl} onClick={() => a.download(target)}><Download className="h-3.5 w-3.5" />PNG</Button>
        {canEdit && !busy && <Button size="sm" variant="ghost" onClick={() => setImportOpen(true)}><Upload className="h-3.5 w-3.5" />Import artwork</Button>}
        {canEdit && (d.status === "failed" || v?.status === "failed") && <Button size="sm" variant="outline" onClick={() => a.retry(target)}><RefreshCcw className="h-3.5 w-3.5" />Retry</Button>}
      </div>
      {busy && <Notice tone="blue" className="mb-4">{d.status === "quality_review" ? "Quality Control is inspecting the file and mockups are rendering." : "The Design Studio is working on this design."} This page updates automatically.</Notice>}
      {v?.error && <Notice tone="red" className="mb-4" title="Generation failed">{v.error}</Notice>}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="grid grid-cols-2 gap-px bg-line">
              <Link href={`/designs/${d.id}/preview`} className="checker relative aspect-[5/6]">{v?.artworkUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={v.artworkUrl} alt={`${d.name} artwork`} className="absolute inset-0 h-full w-full object-contain p-4" /> : <Skeleton className="absolute inset-0 rounded-none" />}<span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">Transparent PNG</span></Link>
              <Link href={`/designs/${d.id}/preview`} className="relative aspect-[5/6] bg-white">{v?.urls.front ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={v.urls.front} alt={`${d.name} mockup`} className="absolute inset-0 h-full w-full object-contain" /> : <Skeleton className="absolute inset-0 rounded-none" />}<span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">Front mockup</span></Link>
            </div>
          </Card>
          <Card>
            <CardHeader title="Creative brief" sub={v?.concept ? `${v.concept.style} · ${v.source.replace("_", " ")}` : undefined} />
            <div className="space-y-2 p-4 text-sm">
              <p className="whitespace-pre-wrap">{d.prompt}</p>
              {v?.concept && <p className="text-xs text-muted">Text on garment: {[v.concept.headline, v.concept.subline, v.concept.tagline, v.concept.year].filter(Boolean).map((t) => `“${t}”`).join(" · ")}</p>}
              {v?.concept?.notes && <p className="text-xs text-muted">Rationale: {v.concept.notes}</p>}
              {v?.instruction && <p className="text-xs text-muted">This version’s revision request: “{v.instruction}”</p>}
              {d.tags.length > 0 && <div className="flex flex-wrap gap-1">{d.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>}
              <dl className="grid grid-cols-2 gap-y-1 pt-2 text-xs">
                <dt className="text-muted">Collection</dt><dd>{d.collectionId ? <Link className="text-info" href={`/collections/${d.collectionId}`}>{d.collectionName ?? d.collectionId}</Link> : "—"}</dd>
                <dt className="text-muted">Trend</dt><dd>{d.trendTitle ?? "—"}{d.trendScore !== undefined && ` (${d.trendScore})`}</dd>
                <dt className="text-muted">Product</dt><dd>{data.product ? <Link className="text-info" href={`/products/${data.product.id}/preview`}>{data.product.sku} · {data.product.status.replace(/_/g, " ")}</Link> : "Created after approval"}</dd>
                <dt className="text-muted">Created</dt><dd>{ago(d.createdAt)} by {d.createdBy}</dd>
              </dl>
            </div>
          </Card>
        </div>
        <div className="space-y-4">
          <Card><CardHeader title="Quality control" /><div className="p-4"><QcPanel v={v} /></div></Card>
          <Card><CardHeader title="Economics" /><div className="p-4"><EconomicsPanel d={d} /></div></Card>
          <Card><CardHeader title="Print specs" /><div className="p-4"><SpecsPanel data={data} v={v} /></div></Card>
          <Card><CardHeader title="Decisions" /><div className="p-4"><HistoryPanel data={data} /></div></Card>
          <Card><CardHeader title="Activity" /><div className="max-h-80 overflow-y-auto"><ActivityFeed entity={d.id} limit={40} /></div></Card>
        </div>
      </div>
      {a.node}
      <ArtworkImportModal open={importOpen} onOpenChange={setImportOpen} designId={d.id} />
    </>
  );
}
