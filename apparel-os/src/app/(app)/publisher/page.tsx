"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Pause, Pencil, Send, ShieldCheck, XCircle, FileText } from "lucide-react";
import { toast } from "sonner";
import { api, useApi } from "@/lib/client";
import { Badge, Button, Card, Empty, Field, Input, Modal, Notice, PageHeader, Skeleton, StatusBadge, Tabs, Textarea, useConfirm, cn, DemoBadge } from "@/components/ui";
import type { ChannelListing } from "@/lib/types";
import { ago, usd } from "@/lib/format";

type Row = ChannelListing & { productName?: string; sku?: string; productStatus?: string; imageUrl?: string };
const LABEL: Record<string, string> = { etsy: "Etsy", woocommerce: "WordPress / WooCommerce", shopify: "Shopify" };

function PublisherInner() {
  const sp = useSearchParams();
  const product = sp.get("product");
  const [channel, setChannel] = useState("all");
  const q = useApi<{ listings: Row[]; configured: Record<string, boolean> }>(`/api/listings${product ? `?product=${product}` : ""}`, { refetchInterval: 3000 });
  const fin = useApi<{ permissions: { allowListingFees: boolean } }>("/api/finance");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<Row | null>(null);
  const [checks, setChecks] = useState<Row | null>(null);
  const confirm = useConfirm();
  const rows = (q.data?.listings ?? []).filter((l) => channel === "all" || l.channel === channel);

  const run = async (action: string, ids: string[]) => {
    try {
      const r = await api<{ results: { id: string; ok: boolean; error?: string; failed?: { label: string; detail?: string }[] }[] }>("/api/listings", { body: { action, ids } });
      const ok = r.results.filter((x) => x.ok).length;
      const bad = r.results.filter((x) => !x.ok);
      if (ok) toast.success(action === "validate" ? `${ok} listing(s) pass every check` : `${ok} listing(s) queued`);
      for (const b of bad.slice(0, 4)) toast.error(`${rows.find((x) => x.id === b.id)?.productName ?? b.id}: ${b.failed?.map((f) => f.label).join(", ") || b.error}`);
      setSel(new Set());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  const publish = async (ids: string[], live: boolean) => {
    const hasEtsy = rows.some((r) => ids.includes(r.id) && r.channel === "etsy");
    if (await confirm.ask({ title: live ? `Publish ${ids.length} listing(s) live?` : `Create ${ids.length} draft listing(s) on the channel?`, body: live ? `Products become visible to customers.${hasEtsy ? fin.data?.permissions.allowListingFees ? " Etsy charges its listing fee for each activated listing." : " Etsy listings stay drafts because listing fees are not authorised in Settings." : ""} Validation runs first; nothing is published where it fails.` : "Drafts are created in the store's admin and are not visible to customers.", confirm: live ? "Publish live" : "Create drafts", tone: live ? "success" : "primary" })) run(live ? "publish" : "draft", ids);
  };

  return (
    <>
      <PageHeader icon={Send} title="Multichannel Publisher" sub="Validate and publish approved, mapped products. Live URLs come only from each channel's API response — never constructed." />
      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        {(["etsy", "woocommerce", "shopify"] as const).map((c) => (
          <Card key={c} className="flex items-center justify-between p-3">
            <div><div className="text-sm font-medium">{LABEL[c]}</div><div className="text-xs text-muted">{(q.data?.listings ?? []).filter((l) => l.channel === c && l.status === "live").length} live</div></div>
            {q.data?.configured[c] ? <Badge tone="green" dot>Connected</Badge> : <Link href="/integrations"><Badge tone="amber" dot>Not connected</Badge></Link>}
          </Card>
        ))}
      </div>
      {product && <Notice tone="blue" className="mb-3">Showing listings for one product. <Link className="font-medium underline" href="/publisher">Show all</Link></Notice>}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Tabs value={channel} onChange={setChannel} items={[{ value: "all", label: "All channels" }, { value: "etsy", label: "Etsy" }, { value: "woocommerce", label: "WooCommerce" }, { value: "shopify", label: "Shopify" }]} />
        {sel.size > 0 && (
          <div className="ml-auto flex gap-1.5">
            <Badge tone="blue">{sel.size} selected</Badge>
            <Button size="sm" variant="outline" onClick={() => run("validate", [...sel])}><ShieldCheck className="h-3.5 w-3.5" />Validate</Button>
            <Button size="sm" variant="outline" onClick={() => publish([...sel], false)}><FileText className="h-3.5 w-3.5" />Publish as draft</Button>
            <Button size="sm" variant="success" onClick={() => publish([...sel], true)}><Send className="h-3.5 w-3.5" />Publish live</Button>
          </div>
        )}
      </div>
      {q.isLoading ? <Skeleton className="h-64" /> : rows.length === 0 ? <Empty icon={Send} title="No listings yet" sub="Listing drafts are created for every channel when an approved design becomes a product." /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="border-b border-line text-left text-xs text-muted">
              <tr><th className="w-8 p-3"><input type="checkbox" aria-label="Select all" checked={sel.size === rows.length} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th><th>Product</th><th>Channel</th><th>Status</th><th className="text-right">Price</th><th>Checks</th><th>Updated</th><th className="text-right pr-3">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((l) => {
                const failed = l.validation.filter((v) => !v.passed).length;
                return (
                  <tr key={l.id} className={cn("hover:bg-surface-2/50", sel.has(l.id) && "bg-blue-50/50 dark:bg-blue-500/5")}>
                    <td className="p-3"><input type="checkbox" aria-label="Select" checked={sel.has(l.id)} onChange={(e) => setSel((s) => { const n = new Set(s); if (e.target.checked) n.add(l.id); else n.delete(l.id); return n; })} /></td>
                    <td>
                      <div className="flex items-center gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={l.imageUrl} alt="" className="h-10 w-9 rounded border border-line bg-white object-contain" />
                        <div className="min-w-0"><Link href={`/products/${l.productId}/preview`} className="block truncate font-medium hover:underline">{l.productName}</Link><div className="font-mono text-[10px] text-muted">{l.sku}</div></div>
                        {l.demo && <DemoBadge />}
                      </div>
                    </td>
                    <td>{LABEL[l.channel]}</td>
                    <td>
                      <div className="flex items-center gap-1.5"><StatusBadge status={l.status} />{["validating", "publishing"].includes(l.status) && <span className="h-3 w-3 animate-spin rounded-full border-2 border-line border-t-info" />}</div>
                      {l.error && <div className="mt-0.5 max-w-[220px] truncate text-[11px] text-bad" title={l.error}>{l.error}</div>}
                    </td>
                    <td className="text-right tabular-nums">{usd(l.payload.price)}</td>
                    <td>{l.validation.length ? <button onClick={() => setChecks(l)} className={cn("text-xs font-medium", failed ? "text-bad" : "text-ok")}>{failed ? `${failed} failing` : "All pass"}</button> : <button onClick={() => run("validate", [l.id])} className="text-xs text-info">Run checks</button>}</td>
                    <td className="text-xs text-muted">{ago(l.updatedAt)}</td>
                    <td className="pr-3">
                      <div className="flex justify-end gap-1">
                        {l.liveUrl && <a href={l.liveUrl} target="_blank" rel="noreferrer" className="inline-flex h-7 items-center gap-1 rounded-lg bg-ok px-2.5 text-xs font-medium text-white"><ExternalLink className="h-3.5 w-3.5" />View live product</a>}
                        {l.adminUrl && !l.liveUrl && <a href={l.adminUrl} target="_blank" rel="noreferrer" className="inline-flex h-7 items-center gap-1 rounded-lg border border-line px-2.5 text-xs">Admin<ExternalLink className="h-3 w-3" /></a>}
                        {!["live", "publishing", "validating"].includes(l.status) && <Button size="sm" variant="ghost" onClick={() => setEdit(l)}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {!["live", "publishing", "validating"].includes(l.status) && <Button size="sm" variant="primary" onClick={() => publish([l.id], true)}>Publish</Button>}
                        {l.status === "live" && <Button size="sm" variant="outline" onClick={async () => (await confirm.ask({ title: "Pause this listing?", body: "It is deactivated on the channel.", confirm: "Pause", tone: "danger" })) && run("pause", [l.id])}><Pause className="h-3.5 w-3.5" />Pause</Button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <Modal wide open={!!checks} onOpenChange={(v) => !v && setChecks(null)} title="Pre-publish validation" description={checks ? `${checks.productName} → ${LABEL[checks.channel]}` : ""}>
        <ul className="space-y-1.5 text-sm">
          {checks?.validation.map((v) => <li key={v.label} className="flex gap-2">{v.passed ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />}<span><b className="font-medium">{v.label}</b>{v.detail && <span className="text-muted"> — {v.detail}</span>}</span></li>)}
        </ul>
      </Modal>
      {edit && <EditListing l={edit} onClose={() => setEdit(null)} />}
      {confirm.node}
    </>
  );
}

function EditListing({ l, onClose }: { l: Row; onClose: () => void }) {
  const [p, setP] = useState({ title: l.payload.title, description: l.payload.description, tags: l.payload.tags.join(", "), price: String(l.payload.price), seoTitle: l.payload.seoTitle ?? "", seoDescription: l.payload.seoDescription ?? "" });
  const [busy, setBusy] = useState(false);
  const limit = l.channel === "etsy" ? 140 : 255;
  return (
    <Modal wide open onOpenChange={(v) => !v && onClose()} title={`Edit ${LABEL[l.channel]} listing`} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={async () => { setBusy(true); try { const r = await api<{ results: { ok: boolean; error?: string }[] }>("/api/listings", { body: { action: "update", id: l.id, payload: { ...p, tags: p.tags.split(",").map((t) => t.trim()).filter(Boolean), price: Number(p.price) } } }); if (!r.results[0].ok) throw new Error(r.results[0].error); toast.success("Listing saved"); onClose(); } catch (e) { toast.error(String(e instanceof Error ? e.message : e)); } finally { setBusy(false); } }}>Save</Button></>}>
      <div className="space-y-3">
        <Field label={`Title (${p.title.length}/${limit})`}><Input value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} /></Field>
        <Field label="Description"><Textarea className="min-h-32" value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} /></Field>
        <Field label={`Tags (comma-separated)${l.channel === "etsy" ? " — max 13, 20 chars each" : ""}`}><Input value={p.tags} onChange={(e) => setP({ ...p, tags: e.target.value })} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Price (USD)"><Input type="number" step="0.01" value={p.price} onChange={(e) => setP({ ...p, price: e.target.value })} /></Field>
          <Field label="SEO title" className="col-span-2"><Input value={p.seoTitle} onChange={(e) => setP({ ...p, seoTitle: e.target.value })} /></Field>
        </div>
        <Field label="SEO description"><Textarea className="min-h-16" value={p.seoDescription} onChange={(e) => setP({ ...p, seoDescription: e.target.value })} /></Field>
        <div className="text-xs text-muted">Disclosures always included: {l.payload.disclosures.join(" ")}</div>
      </div>
    </Modal>
  );
}

export default function PublisherPage() {
  return <Suspense><PublisherInner /></Suspense>;
}
