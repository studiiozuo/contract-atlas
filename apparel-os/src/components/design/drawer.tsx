"use client";
import { useEffect, useState } from "react";
import { ExternalLink, ThumbsDown, ThumbsUp, RotateCcw, Download, Link2, Wand2 } from "lucide-react";
import { useApi } from "@/lib/client";
import { Drawer, Button, Card, CardHeader, Skeleton, StatusBadge } from "../ui";
import { Viewer, slidesFor } from "./viewer";
import { QcPanel, EconomicsPanel, SpecsPanel } from "./info";
import type { DesignDetailData } from "./types";
import type { useDesignActions } from "./actions";

export function DesignDrawer({ id, onClose, actions, role, onNext }: { id: string | null; onClose: () => void; actions: ReturnType<typeof useDesignActions>; role?: string; onNext?: () => void }) {
  const q = useApi<DesignDetailData>(id ? `/api/designs/${id}` : null, { refetchInterval: 5000 });
  const [slide, setSlide] = useState(0);
  useEffect(() => setSlide(0), [id]);
  const d = q.data?.design;
  const v = q.data?.versions.find((x) => x.id === d?.currentVersionId);
  const canEdit = role !== "viewer";
  const awaiting = d && ["pending_approval", "revision_requested", "rejected"].includes(d.status) && v?.status === "ready";
  return (
    <Drawer open={!!id} onOpenChange={(o) => !o && onClose()} title={d ? <span className="flex items-center gap-2">{d.name} <StatusBadge status={d.status} /> <span className="text-xs font-normal text-muted">v{v?.number}</span></span> : "Loading…"} width="max-w-4xl">
      {!q.data ? (
        <div className="space-y-3 p-4"><Skeleton className="h-[60vh]" /><Skeleton className="h-24" /></div>
      ) : (
        <div className="space-y-3 p-4">
          <div className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap gap-1.5 border-b border-line bg-surface/95 px-4 py-2 backdrop-blur">
            {canEdit && <Button size="sm" variant="success" disabled={!awaiting} onClick={() => d && actions.open("approve", { ...d, version: v })}><ThumbsUp className="h-3.5 w-3.5" />Approve</Button>}
            {canEdit && <Button size="sm" variant="outline" onClick={() => d && actions.open("revise", { ...d, version: v })}><RotateCcw className="h-3.5 w-3.5" />Revise</Button>}
            {canEdit && <Button size="sm" variant="outline" className="text-bad" onClick={() => d && actions.open("reject", { ...d, version: v })}><ThumbsDown className="h-3.5 w-3.5" />Reject</Button>}
            {canEdit && <Button size="sm" variant="ghost" onClick={() => d && actions.open("variations", { ...d, version: v })}><Wand2 className="h-3.5 w-3.5" />Variations</Button>}
            <Button size="sm" variant="ghost" disabled={!v?.downloadUrl} onClick={() => v?.downloadUrl && (location.href = v.downloadUrl)}><Download className="h-3.5 w-3.5" />PNG</Button>
            {canEdit && <Button size="sm" variant="ghost" onClick={() => d && actions.copyApproval({ ...d, version: v })}><Link2 className="h-3.5 w-3.5" />Approval link</Button>}
            <a href={`/designs/${id}/preview`} target="_blank" rel="noreferrer" className="ml-auto inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-info hover:bg-surface-2"><ExternalLink className="h-3.5 w-3.5" />Open full page</a>
            {onNext && <Button size="sm" variant="primary" onClick={onNext}>Next</Button>}
          </div>
          <Viewer className="h-[62vh]" slides={slidesFor(v)} index={slide} onIndex={setSlide} />
          <div className="grid gap-3 md:grid-cols-2">
            <Card><CardHeader title="Quality control" /><div className="p-4"><QcPanel v={v} /></div></Card>
            <div className="space-y-3">
              <Card><CardHeader title="Unit economics" /><div className="p-4"><EconomicsPanel d={q.data.design} /></div></Card>
              <Card><CardHeader title="Specifications" /><div className="p-4"><SpecsPanel data={q.data} v={v} /></div></Card>
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}
