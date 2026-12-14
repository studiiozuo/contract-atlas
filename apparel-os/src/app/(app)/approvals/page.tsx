"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { CheckCircle2, Download, Search, Smartphone, ThumbsDown, ThumbsUp, X, Link2 } from "lucide-react";
import { toast } from "sonner";
import { api, copyText, useApi } from "@/lib/client";
import { Button, Empty, Input, PageHeader, Select, Skeleton, Tabs, useConfirm, Modal, Textarea, Badge } from "@/components/ui";
import { DesignCard } from "@/components/design/card";
import { DesignDrawer } from "@/components/design/drawer";
import { useDesignActions } from "@/components/design/actions";
import type { DesignCardData } from "@/components/design/types";
import type { Collection } from "@/lib/types";

const TABS = [
  { value: "pending_approval", label: "Pending approval" },
  { value: "revision_requested", label: "Revisions" },
  { value: "queued,generating,processing,quality_review", label: "In production" },
  { value: "approved,supplier_mapping,ready_to_publish", label: "Approved" },
  { value: "publishing,published", label: "Published" },
  { value: "rejected,failed", label: "Rejected / failed" },
  { value: "", label: "All" },
];

function ApprovalsInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState(sp.get("status") ?? "pending_approval");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("updated");
  const [col, setCol] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(sp.get("open"));
  const [batch, setBatch] = useState<null | { results: { id: string; ok: boolean; error?: string }[]; label: string }>(null);
  const [bulkNote, setBulkNote] = useState<null | "reject">(null);
  const [note, setNote] = useState("");
  const confirm = useConfirm();
  const url = `/api/designs?status=${encodeURIComponent(status)}&sort=${sort}${q ? `&q=${encodeURIComponent(q)}` : ""}${col ? `&collection=${col}` : ""}&limit=300`;
  const data = useApi<{ designs: DesignCardData[]; total: number; counts: Record<string, number> }>(url, { refetchInterval: 6000 });
  const me = useApi<{ user: { role: string } | null }>("/api/auth/me");
  const cols = useApi<{ collections: Collection[] }>("/api/collections");
  const role = me.data?.user?.role;
  const list = data.data?.designs ?? [];
  const actions = useDesignActions({ role });
  useEffect(() => setSel(new Set()), [status]);
  const count = (s: string) => (s ? s.split(",").reduce((a, k) => a + (data.data?.counts[k] ?? 0), 0) : Object.values(data.data?.counts ?? {}).reduce((a, b) => a + b, 0));
  const idx = useMemo(() => list.findIndex((d) => d.id === open), [list, open]);

  const runBatch = async (label: string, op: Record<string, unknown>, ids = [...sel]) => {
    const t = toast.loading(`${label}: 0/${ids.length}`);
    try {
      const r = await api<{ results: { id: string; ok: boolean; error?: string }[]; ok: number; failed: number }>("/api/designs/batch", { body: { ids, op } });
      toast.dismiss(t);
      r.failed ? toast.warning(`${label}: ${r.ok} done, ${r.failed} failed`) : toast.success(`${label}: ${r.ok} done`);
      setBatch({ results: r.results, label });
      setSel(new Set());
      data.refetch();
    } catch (e) {
      toast.dismiss(t);
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <PageHeader
        icon={CheckCircle2}
        title="Design Approval Center"
        sub="Every design needs explicit human approval. Approving locks that version; publishing is a separate step."
        actions={
          <>
            <Button variant="outline" onClick={() => router.push("/review")}><Smartphone className="h-4 w-4" />Swipe review</Button>
            {role === "owner" && (
              <Button variant="outline" onClick={async () => { try { const r = await api<{ url: string; expiresAt: string }>("/api/review/links", { body: { action: "issue" } }); copyText(r.url, `Phone review link copied — expires ${new Date(r.expiresAt).toLocaleString()}`); } catch (e) { toast.error(String(e instanceof Error ? e.message : e)); } }}>
                <Link2 className="h-4 w-4" />Phone review link
              </Button>
            )}
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Tabs value={status} onChange={setStatus} items={TABS.map((t) => ({ ...t, count: count(t.value) }))} />
        <div className="relative ml-auto w-full sm:w-60">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted" />
          <Input className="pl-8" placeholder="Search name, tag, ID" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="w-auto" value={col} onChange={(e) => setCol(e.target.value)} aria-label="Collection">
          <option value="">All collections</option>
          {cols.data?.collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select className="w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="updated">Recently updated</option>
          <option value="quality">Quality score</option>
          <option value="trend">Trend score</option>
        </Select>
      </div>

      {sel.size > 0 && (
        <div className="sticky top-16 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-info/40 bg-surface p-2 shadow-lg">
          <Badge tone="blue">{sel.size} selected</Badge>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set(list.map((d) => d.id)))}>Select all {list.length}</Button>
          <div className="ml-auto flex flex-wrap gap-1.5">
            {role !== "viewer" && (
              <Button size="sm" variant="success" onClick={async () => (await confirm.ask({ title: `Approve ${sel.size} designs?`, body: "Each design's current version is approved and locked exactly as shown. Designs that fail mandatory checks or the IP screen are skipped and reported.", confirm: `Approve ${sel.size}`, tone: "success" })) && runBatch("Approve", { action: "approve", confirm: true })}>
                <ThumbsUp className="h-3.5 w-3.5" />Approve
              </Button>
            )}
            {role !== "viewer" && <Button size="sm" variant="outline" className="text-bad" onClick={() => setBulkNote("reject")}><ThumbsDown className="h-3.5 w-3.5" />Reject</Button>}
            <Button size="sm" variant="outline" onClick={() => (location.href = `/api/designs/export?ids=${[...sel].join(",")}`)}><Download className="h-3.5 w-3.5" />Download ZIP</Button>
            <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}><X className="h-3.5 w-3.5" /></Button>
          </div>
        </div>
      )}

      {data.isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="aspect-[3/5]" />)}</div>
      ) : list.length === 0 ? (
        <Empty icon={CheckCircle2} title={status === "pending_approval" ? "Nothing waiting for approval" : "No designs here"} sub="Generate designs in the AI Design Studio; they arrive here after rendering and quality control." action={<Button variant="primary" onClick={() => router.push("/studio?generate=1")}>Generate designs</Button>} />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {list.map((d) => (
            <DesignCard key={d.id} d={d} role={role} actions={actions} selected={sel.has(d.id)} onSelect={(v) => setSel((s) => { const n = new Set(s); if (v) n.add(d.id); else n.delete(d.id); return n; })} onPreview={() => setOpen(d.id)} />
          ))}
        </div>
      )}
      <DesignDrawer id={open} onClose={() => setOpen(null)} actions={actions} role={role} onNext={idx >= 0 && idx < list.length - 1 ? () => setOpen(list[idx + 1].id) : undefined} />
      {actions.node}
      {confirm.node}
      <Modal open={bulkNote === "reject"} onOpenChange={(v) => !v && setBulkNote(null)} title={`Reject ${sel.size} designs?`} footer={<><Button variant="outline" onClick={() => setBulkNote(null)}>Cancel</Button><Button variant="danger" onClick={() => { setBulkNote(null); runBatch("Reject", { action: "reject", confirm: true, note }); }}>Reject {sel.size}</Button></>}>
        <Textarea placeholder="Reason (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
      <Modal wide open={!!batch} onOpenChange={(v) => !v && setBatch(null)} title={`${batch?.label} — results`} footer={<>
        {!!batch?.results.filter((r) => !r.ok).length && <Button variant="outline" onClick={() => { const failed = batch!.results.filter((r) => !r.ok).map((r) => r.id); setBatch(null); setSel(new Set(failed)); }}>Select failed items</Button>}
        <Button variant="primary" onClick={() => setBatch(null)}>Done</Button></>}>
        <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">
          {batch?.results.map((r) => (
            <li key={r.id} className="flex gap-2"><span className={r.ok ? "text-ok" : "text-bad"}>{r.ok ? "✓" : "✗"}</span><span className="font-medium">{list.find((d) => d.id === r.id)?.name ?? r.id}</span>{r.error && <span className="text-muted">— {r.error}</span>}</li>
          ))}
        </ul>
      </Modal>
    </>
  );
}

export default function ApprovalsPage() {
  return <Suspense><ApprovalsInner /></Suspense>;
}
