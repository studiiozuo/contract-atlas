"use client";
import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Send } from "lucide-react";
import { toast } from "sonner";
import { api, useApi } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Field, Input, Notice, Skeleton, StatusBadge, Textarea, Tabs } from "@/components/ui";
import { Viewer } from "@/components/design/viewer";
import type { ChannelListing, Design, Product, SupplierMapping, SupplierProduct } from "@/lib/types";
import { usd } from "@/lib/format";

interface Data { product: Product; images: { id: string; url: string }[]; listings: ChannelListing[]; mapping: SupplierMapping | null; design: Design | null; garment?: SupplierProduct }

export default function ProductPreview({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = use(params);
  const q = useApi<Data>(`/api/products/${productId}`, { refetchInterval: 6000 });
  const [i, setI] = useState(0);
  const [ch, setCh] = useState<string>("etsy");
  const [edit, setEdit] = useState<{ price: string; description: string } | null>(null);
  if (q.error) return <Notice tone="red" title="Product not found">{q.error.message}</Notice>;
  if (!q.data) return <Skeleton className="h-[70vh]" />;
  const { product: p, images, listings, mapping, garment } = q.data;
  const l = listings.find((x) => x.channel === ch);
  return (
    <>
      <Link href="/products" className="mb-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="h-3 w-3" />Product Catalog</Link>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">{p.name}</h1><StatusBadge status={p.status} /><span className="font-mono text-xs text-muted">{p.sku}</span>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => (location.href = `/designs/${p.designId}`)}>Design</Button>
          <Button variant="primary" onClick={() => (location.href = `/publisher?product=${p.id}`)}><Send className="h-4 w-4" />Publish…</Button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Viewer className="h-[70vh]" slides={images.map((im, k) => ({ key: im.id, label: `Image ${k + 1}`, url: im.url, kind: "mockup" as const }))} index={i} onIndex={setI} />
        <div className="space-y-3">
          <Card>
            <CardHeader title="Pricing & economics" actions={<Button size="sm" variant="ghost" onClick={() => setEdit({ price: String(p.retailPrice), description: p.description })}>Edit</Button>} />
            <dl className="grid grid-cols-2 gap-1.5 p-4 text-sm">
              <dt className="text-muted">Retail</dt><dd className="text-right font-semibold">{usd(p.retailPrice)}</dd>
              <dt className="text-muted">Production + shipping</dt><dd className="text-right">{usd(p.productionCost + p.shippingCost)}</dd>
              <dt className="text-muted">Fees</dt><dd className="text-right">{p.feesPct}%</dd>
              <dt className="text-muted">Contribution</dt><dd className="text-right font-semibold text-ok">{usd(p.contribution)}</dd>
            </dl>
            {!p.costVerified && <p className="px-4 pb-3 text-xs text-warn">Costs are from an unverified garment template.</p>}
          </Card>
          <Card>
            <CardHeader title="Variants" sub={`${p.colors.length} colours × ${p.sizes.length} sizes = ${p.variants.length} SKUs`} />
            <div className="space-y-2 p-4 text-xs">
              <div className="flex flex-wrap gap-1">{p.colors.map((c) => <span key={c.name} className="flex items-center gap-1 rounded border border-line px-1.5 py-0.5"><span className="h-3 w-3 rounded-sm border border-line" style={{ background: c.hex }} />{c.name}</span>)}</div>
              <div className="flex flex-wrap gap-1">{p.sizes.map((s) => <Badge key={s}>{s}</Badge>)}</div>
              <div>Garment: {garment?.name}{garment && !garment.verified && " (unverified)"} · Print: {p.printLocations.join(", ")}</div>
              {p.sizeChart.length > 0 && (
                <table className="w-full"><thead className="text-muted"><tr><th className="text-left">Size</th><th className="text-right">Chest (in)</th><th className="text-right">Length (in)</th></tr></thead>
                  <tbody>{p.sizeChart.map((r) => <tr key={r.size}><td>{r.size}</td><td className="text-right">{r.chestIn}</td><td className="text-right">{r.lengthIn}</td></tr>)}</tbody></table>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="Tapstitch mapping" actions={<StatusBadge status={mapping?.status ?? "none"} />} />
            <div className="p-4 text-xs text-muted">{mapping?.status === "verified" ? <>Tapstitch ref <b className="text-fg">{mapping.tapstitchProductRef}</b> · verified by {mapping.verifiedBy}</> : <Link className="text-info" href={`/fulfillment?mapping=${mapping?.id ?? ""}`}>Complete the assisted Tapstitch setup →</Link>}</div>
          </Card>
          <Card>
            <CardHeader title="Channel listing preview" actions={<Tabs value={ch} onChange={setCh} items={listings.map((x) => ({ value: x.channel, label: x.channel }))} />} />
            {l && (
              <div className="space-y-2 p-4 text-sm">
                <div className="flex items-center gap-2"><StatusBadge status={l.status} />{l.liveUrl && <a href={l.liveUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs font-medium text-info">View live product <ExternalLink className="h-3 w-3" /></a>}</div>
                <div className="font-semibold">{l.payload.title}</div>
                <div className="text-lg font-semibold">{usd(l.payload.price)}</div>
                <p className="whitespace-pre-wrap text-xs text-muted">{l.payload.description}</p>
                <div className="flex flex-wrap gap-1">{l.payload.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>
                {l.error && <Notice tone="red">{l.error}</Notice>}
              </div>
            )}
          </Card>
        </div>
      </div>
      {edit && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setEdit(null)}>
          <Card className="w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 font-semibold">Edit product</h2>
            <div className="space-y-3">
              <Field label="Retail price (USD)"><Input type="number" step="0.01" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></Field>
              <Field label="Description"><Textarea className="min-h-32" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
              <Button variant="primary" onClick={async () => { try { await api(`/api/products/${p.id}`, { method: "PATCH", body: { retailPrice: Number(edit.price), description: edit.description, rebuildListings: true } }); toast.success("Saved — draft listings rebuilt"); setEdit(null); q.refetch(); } catch (e) { toast.error(String(e instanceof Error ? e.message : e)); } }}>Save</Button>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
