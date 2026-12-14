"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, Columns2, Download, Link2, RotateCcw, ThumbsDown, ThumbsUp, History, Upload, Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, useApi, copyText, absUrl } from "@/lib/client";
import { Button, Badge, StatusBadge, Card, CardHeader, Skeleton, Notice, Select, Modal, Input, cn, DemoBadge } from "../ui";
import { Viewer, slidesFor } from "./viewer";
import { useDesignActions } from "./actions";
import { QcPanel, EconomicsPanel, SpecsPanel, HistoryPanel } from "./info";
import type { DesignDetailData, DesignCardData } from "./types";
import { ago } from "@/lib/format";

/** Full-screen preview / approval workspace. Works with a session or with a secure review token. */
export function DesignWorkspace({ id, token, mode }: { id: string; token?: string; mode: "preview" | "approve" }) {
  const router = useRouter();
  const path = token ? `/api/review?design=${id}&t=${encodeURIComponent(token)}` : `/api/designs/${id}`;
  const q = useApi<DesignDetailData>(path, { refetchInterval: (qq) => (["queued", "generating", "processing", "quality_review"].includes(qq.state.data?.design.status ?? "") ? 2500 : 15_000) });
  const me = useApi<{ user: { role: string } | null }>(token ? null : "/api/auth/me");
  const queue = useApi<{ queue?: DesignCardData[]; designs?: DesignCardData[] }>(token ? `/api/review?t=${encodeURIComponent(token)}` : "/api/designs?status=pending_approval&limit=200&sort=updated");
  const role = token ? "token" : me.data?.user?.role;
  const [verId, setVerId] = useState<string | null>(null);
  const [slide, setSlide] = useState(0);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const data = q.data;
  const pendingList = (queue.data?.queue ?? queue.data?.designs ?? []).filter((d) => d.status === "pending_approval");
  const nextId = pendingList.find((d) => d.id !== id)?.id;
  const goNext = () => {
    if (!nextId) return toast("No more designs waiting for approval");
    router.push(`/designs/${nextId}/${mode}${token ? `?t=${encodeURIComponent(token)}` : ""}`);
  };
  const actions = useDesignActions({ token, role: role ?? undefined, onDecision: (_id, dec) => { if (dec !== "revise" && nextId) setTimeout(goNext, 400); } });

  useEffect(() => {
    if (data && (!verId || !data.versions.some((v) => v.id === verId))) setVerId(data.design.currentVersionId ?? data.versions.at(-1)?.id ?? null);
  }, [data, verId]);
  const v = data?.versions.find((x) => x.id === verId);
  const slides = useMemo(() => slidesFor(v), [v]);
  const cmp = data?.versions.find((x) => x.id === compareId);
  const cmpSlides = slidesFor(cmp);
  useEffect(() => setSlide((i) => Math.min(i, Math.max(0, slides.length - 1))), [slides.length]);

  if (q.error) return <div className="grid min-h-dvh place-items-center p-6"><Notice tone="red" title="Can't open this design">{q.error.message}</Notice></div>;
  if (!data) return <div className="grid min-h-dvh grid-rows-[56px_1fr] gap-3 p-3"><Skeleton className="h-full" /><Skeleton className="h-full" /></div>;
  const d = data.design;
  const isCurrent = v?.id === d.currentVersionId;
  const target = { ...d, version: isCurrent ? v : d.version };
  const awaiting = ["pending_approval", "revision_requested", "rejected"].includes(d.status) && isCurrent && v?.status === "ready";
  const canAct = role === "token" || role === "owner" || role === "editor";
  const jump = (key: string) => {
    const i = slides.findIndex((s) => s.key === key || s.key.startsWith(key));
    if (i >= 0) setSlide(i);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 md:px-4">
          {!token && <Link href={`/designs/${id}`} className="rounded-md p-1.5 text-muted hover:bg-surface-2" aria-label="Back"><ArrowLeft className="h-4 w-4" /></Link>}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate font-semibold">{d.name}</h1>
              <StatusBadge status={d.status} />
              {d.demo && <DemoBadge />}
              {token && <Badge tone="blue"><ShieldCheck className="h-3 w-3" />Secure link · expires {data.expiresAt ? new Date(data.expiresAt).toLocaleDateString() : ""}</Badge>}
            </div>
            <div className="truncate text-xs text-muted">{d.collectionName ?? "No collection"} · QC {v?.qc?.score ?? "—"} · Trend {d.trendScore ?? "—"} · IP {d.ipStatus} · updated {ago(d.updatedAt)}</div>
          </div>
          <Select value={verId ?? ""} onChange={(e) => setVerId(e.target.value)} className="h-8 w-auto text-xs" aria-label="Version">
            {data.versions.map((x) => <option key={x.id} value={x.id}>v{x.number}{x.id === d.currentVersionId ? " (current)" : ""}{x.id === d.approvedVersionId ? " ✓ approved" : ""}{x.status !== "ready" ? ` · ${x.status}` : ""}</option>)}
          </Select>
          <div className="flex flex-wrap items-center gap-1.5">
            {canAct && (
              <>
                <Button size="sm" variant="success" disabled={!awaiting} onClick={() => actions.open("approve", target)}><ThumbsUp className="h-3.5 w-3.5" />Approve</Button>
                <Button size="sm" variant="outline" disabled={!v?.artworkUrl} onClick={() => actions.open("revise", target)}><RotateCcw className="h-3.5 w-3.5" />Request Revision</Button>
                <Button size="sm" variant="outline" className="text-bad" disabled={["published", "publishing", "rejected"].includes(d.status)} onClick={() => actions.open("reject", target)}><ThumbsDown className="h-3.5 w-3.5" />Reject</Button>
              </>
            )}
            <Button size="sm" variant="ghost" disabled={!v?.downloadUrl} onClick={() => v?.downloadUrl && (location.href = v.downloadUrl)}><Download className="h-3.5 w-3.5" /><span className="hidden sm:inline">Download</span></Button>
            {!token && canAct && <Button size="sm" variant="ghost" onClick={() => actions.copyApproval(target)}><Link2 className="h-3.5 w-3.5" /><span className="hidden sm:inline">Copy Approval Link</span></Button>}
            <Button size="sm" variant="primary" onClick={goNext} disabled={!nextId}>Next<ChevronRight className="h-3.5 w-3.5" /></Button>
          </div>
        </div>
        {mode === "approve" && (
          <div className="border-t border-line bg-surface-2/60 px-4 py-1.5 text-xs text-muted">
            Approval page — nothing is approved until you press <b>Approve</b> and confirm. {!isCurrent && "You are viewing an older version; only the current version can be approved."}
          </div>
        )}
      </header>

      <div className="grid flex-1 gap-3 p-3 md:p-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-h-[60dvh] flex-col gap-2 lg:h-[calc(100dvh-110px)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {[["art", "Artwork"], ["front", "Front"], ["back", "Back"], ["closeup", "Close-up"], ["flat", "Product image"]].map(([k, l]) => (
              <button key={k} onClick={() => jump(k)} disabled={!slides.some((s) => s.key === k)} className={cn("rounded-md px-2 py-1 text-xs disabled:opacity-35", slides[slide]?.key === k ? "bg-accent text-accent-fg" : "bg-surface hover:bg-surface-2")}>{l}</button>
            ))}
            <span className="mx-1 h-4 w-px bg-line" />
            {v?.urls.colors.map((c) => (
              <button key={c.hex} title={`Garment ${c.hex}`} onClick={() => jump(`c${c.hex}`)} className={cn("h-6 w-6 rounded-full border-2", slides[slide]?.key === `c${c.hex}` ? "border-info" : "border-line")} style={{ background: c.hex }} />
            ))}
            <span className="ml-auto flex items-center gap-1.5">
              <Columns2 className="h-3.5 w-3.5 text-muted" />
              <Select value={compareId ?? ""} onChange={(e) => setCompareId(e.target.value || null)} className="h-7 w-auto text-xs" aria-label="Compare with version">
                <option value="">Side-by-side: off</option>
                {data.versions.filter((x) => x.id !== verId && x.status === "ready").map((x) => <option key={x.id} value={x.id}>Compare with v{x.number}</option>)}
              </Select>
            </span>
          </div>
          {v && v.status !== "ready" && !v.artworkUrl ? (
            <Card className="grid flex-1 place-items-center p-6 text-center">
              <div>
                <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-line border-t-info" />
                <div className="font-medium">{v.status === "failed" ? "Generation failed" : "Rendering print file & mockups…"}</div>
                <div className="mt-1 text-sm text-muted">{v.status === "failed" ? v.error : "This page updates automatically."}</div>
              </div>
            </Card>
          ) : (
            <Viewer className="flex-1" slides={slides} index={slide} onIndex={setSlide} compare={cmp ? { label: `v${cmp.number}`, slide: cmpSlides.find((s) => s.key === slides[slide]?.key) ?? cmpSlides[0] } : undefined} />
          )}
        </div>

        <aside className="space-y-3 lg:h-[calc(100dvh-110px)] lg:overflow-y-auto lg:pr-1 scrollbar-thin">
          {!isCurrent && v && (
            <Notice tone="blue" title={`Viewing v${v.number}`}>
              {v.instruction && <>Requested: “{v.instruction}”. </>}
              {!token && canAct && v.status === "ready" && (
                <button className="font-medium underline" onClick={async () => { try { await api(`/api/designs/${id}/action`, { body: { action: "restore", versionId: v.id } }); toast.success(`v${v.number} is now current — approve it to use it`); q.refetch(); } catch (e) { toast.error(e instanceof Error ? e.message : String(e)); } }}>Make this the current version</button>
              )}
            </Notice>
          )}
          {v?.locked && <Notice tone="green" title="Locked approved version"><Lock className="mr-1 inline h-3 w-3" />This file is the approved print file and cannot be modified.</Notice>}
          {d.revisionNote && isCurrent && <Notice tone="amber" title="Last revision">{d.revisionNote}</Notice>}
          <Card><CardHeader title="Quality control" /><div className="p-4"><QcPanel v={v} /></div></Card>
          <Card><CardHeader title="Unit economics" /><div className="p-4"><EconomicsPanel d={d} /></div></Card>
          <Card><CardHeader title="Specifications" /><div className="p-4"><SpecsPanel data={data} v={v} /></div></Card>
          {v?.concept.notes && <Card><CardHeader title="Creative rationale" /><p className="p-4 text-xs text-muted">{v.concept.notes}</p></Card>}
          {!token && <Card><CardHeader title="Brief" actions={canAct && <Button size="sm" variant="ghost" onClick={() => actions.open("prompt", d)}>Edit</Button>} /><p className="whitespace-pre-wrap p-4 text-xs text-muted">{d.prompt}</p></Card>}
          {!token && <Card><CardHeader title="Decision history" actions={<Link href={`/designs/${id}/versions`} className="flex items-center gap-1 text-xs text-info hover:underline"><History className="h-3 w-3" />Versions</Link>} /><div className="p-4"><HistoryPanel data={data} /></div></Card>}
          {!token && canAct && (
            <Card>
              <CardHeader title="Lifestyle & video assets" sub="Import images or videos generated in Higgsfield (via its MCP) or real product photos." actions={<Button size="sm" variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-3.5 w-3.5" />Import</Button>} />
            </Card>
          )}
          {!token && <Button variant="ghost" size="sm" className="w-full" onClick={() => copyText(absUrl(`/designs/${id}/preview`), "Preview link copied (sign-in required)")}>Copy preview link</Button>}
        </aside>
      </div>
      {actions.node}
      <ImportModal open={importOpen} onOpenChange={setImportOpen} designId={id} onDone={() => q.refetch()} />
    </div>
  );
}

export function ImportModal({ open, onOpenChange, designId, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; designId: string; onDone: () => void }) {
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("higgsfield");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Import lifestyle image or video"
      description="PNG/JPEG/WebP/MP4/WebM up to 60 MB. Only import assets you have the rights to use."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!url && !file}
            onClick={async () => {
              setBusy(true);
              const fd = new FormData();
              fd.set("designId", designId);
              fd.set("source", source);
              if (file) fd.set("file", file);
              else fd.set("url", url);
              try {
                const r = await api<{ attachedTo: string }>("/api/assets/import", { form: fd });
                toast.success(`Imported — attached to ${r.attachedTo}`);
                onOpenChange(false);
                setUrl("");
                setFile(null);
                onDone();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Import
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Select value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="higgsfield">Higgsfield (generated in an operator session)</option>
          <option value="photo">Product photo</option>
          <option value="upload">Other (owned asset)</option>
        </Select>
        <Input placeholder="https://… (public file URL)" value={url} onChange={(e) => setUrl(e.target.value)} disabled={!!file} />
        <div className="text-center text-xs text-muted">or</div>
        <input type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
      </div>
    </Modal>
  );
}
