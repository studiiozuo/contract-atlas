"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Columns2, Lock, RotateCcw, ThumbsUp } from "lucide-react";
import { api, useAction, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Notice, Select, Skeleton, StatusBadge, cn, useConfirm } from "@/components/ui";
import { useDesignActions } from "@/components/design/actions";
import type { DesignDetailData, VersionView } from "@/components/design/types";
import { ago } from "@/lib/format";

function Art({ v, label }: { v?: VersionView; label: string }) {
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="checker relative aspect-[5/6] overflow-hidden rounded-lg border border-line">{v?.artworkUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={v.artworkUrl} alt={label} className="absolute inset-0 h-full w-full object-contain p-3" /> : <div className="grid h-full place-items-center text-xs text-muted">{v ? v.status : "Choose a version"}</div>}</div>
      <div className="relative aspect-[5/6] overflow-hidden rounded-lg border border-line bg-white">{v?.urls.front && /* eslint-disable-next-line @next/next/no-img-element */ <img src={v.urls.front} alt="" className="absolute inset-0 h-full w-full object-contain" />}</div>
    </div>
  );
}

export default function VersionsPage({ params }: { params: Promise<{ designId: string }> }) {
  const { designId } = use(params);
  const q = useApi<DesignDetailData>(`/api/designs/${designId}`, { refetchInterval: 5000 });
  const me = useApi<{ user: { role: string } | null }>("/api/auth/me");
  const role = me.data?.user?.role;
  const canEdit = role === "owner" || role === "editor";
  const a = useDesignActions({ role });
  const { ask, node } = useConfirm();
  const [left, setLeft] = useState<string>("");
  const [right, setRight] = useState<string>("");
  const restore = useAction((versionId: string) => api(`/api/designs/${designId}/action`, { body: { action: "restore", versionId } }), { success: "Version restored as current — it needs approval" });
  useEffect(() => {
    if (q.data && !right) {
      const vs = q.data.versions;
      setRight(q.data.design.currentVersionId ?? vs.at(-1)?.id ?? "");
      setLeft((vs.find((v) => v.id === q.data!.design.approvedVersionId) ?? vs.at(-2) ?? vs[0])?.id ?? "");
    }
  }, [q.data, right]);
  if (q.error) return <Notice tone="red" title="Design not found">{q.error.message}</Notice>;
  if (!q.data) return <Skeleton className="h-[70vh]" />;
  const { design: d, versions, approvals } = q.data;
  const L = versions.find((v) => v.id === left);
  const R = versions.find((v) => v.id === right);
  const decisionsFor = (id: string) => approvals.filter((x) => x.versionId === id);
  return (
    <>
      <Link href={`/designs/${d.id}`} className="mb-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="h-3 w-3" />{d.name}</Link>
      <h1 className="mb-1 text-xl font-semibold">Version history</h1>
      <p className="mb-4 text-sm text-muted">Every revision is a new version — nothing is overwritten. Approved versions are locked. Only the current version can be approved; restore an older one to make it current (it then needs approval again).</p>
      <Card className="mb-4">
        <CardHeader title={<span className="flex items-center gap-1.5"><Columns2 className="h-4 w-4" />Side-by-side</span>} />
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <div><Select className="mb-2" value={left} onChange={(e) => setLeft(e.target.value)}>{versions.map((v) => <option key={v.id} value={v.id}>v{v.number}{v.id === d.currentVersionId ? " (current)" : ""}{v.id === d.approvedVersionId ? " (approved)" : ""}</option>)}</Select><Art v={L} label={L ? `v${L.number}` : ""} /></div>
          <div><Select className="mb-2" value={right} onChange={(e) => setRight(e.target.value)}>{versions.map((v) => <option key={v.id} value={v.id}>v{v.number}{v.id === d.currentVersionId ? " (current)" : ""}{v.id === d.approvedVersionId ? " (approved)" : ""}</option>)}</Select><Art v={R} label={R ? `v${R.number}` : ""} /></div>
        </div>
      </Card>
      <div className="space-y-3">
        {[...versions].reverse().map((v) => {
          const current = v.id === d.currentVersionId;
          const decs = decisionsFor(v.id);
          return (
            <Card key={v.id} className={cn("flex flex-col gap-3 p-3 sm:flex-row", current && "ring-2 ring-info/40")}>
              <div className="checker relative h-28 w-24 shrink-0 overflow-hidden rounded-lg border border-line">{v.artworkUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={v.artworkUrl} alt="" className="absolute inset-0 h-full w-full object-contain p-1" />}</div>
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold">v{v.number}</span>
                  {current && <Badge tone="blue">current</Badge>}
                  {v.id === d.approvedVersionId && <Badge tone="green">approved</Badge>}
                  {v.locked && <Badge><Lock className="h-3 w-3" />locked</Badge>}
                  {v.status === "ready" ? <Badge tone={v.qc?.passed ? "green" : "red"}>{v.qc ? (v.qc.passed ? "QC passed" : "QC failed") : "not inspected"}</Badge> : <StatusBadge status={v.status} />}
                  <span className="text-xs text-muted">{ago(v.createdAt)} · {v.source.replace("_", " ")}</span>
                </div>
                {v.instruction ? <p className="mt-1 text-xs">Revision request: “{v.instruction}”</p> : <p className="mt-1 text-xs text-muted">Original generation</p>}
                {v.qc && <p className="text-xs text-muted">QC score {v.qc.score} · IP {v.qc.ip.status}{v.qc.checks.filter((c) => !c.passed).length ? ` · ${v.qc.checks.filter((c) => !c.passed).map((c) => c.label).join(", ")}` : ""}</p>}
                {decs.map((x) => <p key={x.id} className="text-xs"><Badge tone={x.decision === "approved" ? "green" : x.decision === "rejected" ? "red" : "amber"}>{x.decision.replace("_", " ")}</Badge> <span className="text-muted">{x.actor} · {ago(x.at)}{x.note && ` · “${x.note}”`}</span></p>)}
                {v.error && <p className="text-xs text-bad">{v.error}</p>}
              </div>
              <div className="flex shrink-0 flex-wrap items-start gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => { setLeft(right); setRight(v.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Columns2 className="h-3.5 w-3.5" />Compare</Button>
                {canEdit && !current && v.status === "ready" && <Button size="sm" variant="outline" onClick={async () => { if (await ask({ title: `Restore v${v.number}?`, body: "It becomes the current version and needs approval. No version is deleted.", confirm: "Restore" })) restore.mutate(v.id); }}><RotateCcw className="h-3.5 w-3.5" />Restore</Button>}
                {canEdit && current && v.status === "ready" && ["pending_approval", "revision_requested", "rejected"].includes(d.status) && <Button size="sm" variant="success" onClick={() => a.open("approve", { ...d, version: v })}><ThumbsUp className="h-3.5 w-3.5" />Approve v{v.number}</Button>}
              </div>
            </Card>
          );
        })}
      </div>
      {node}
      {a.node}
    </>
  );
}
