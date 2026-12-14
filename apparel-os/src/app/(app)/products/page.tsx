"use client";
import Link from "next/link";
import { useState } from "react";
import { ExternalLink, Shirt } from "lucide-react";
import { useApi } from "@/lib/client";
import { Card, Empty, PageHeader, Skeleton, StatusBadge, Tabs, Badge, DemoBadge } from "@/components/ui";
import type { Product } from "@/lib/types";
import { usd } from "@/lib/format";

type Row = Product & { imageUrl?: string; listings: { id: string; channel: string; status: string; liveUrl?: string }[]; mapping: string };

export default function ProductsPage() {
  const [status, setStatus] = useState("");
  const q = useApi<{ products: Row[] }>(`/api/products${status ? `?status=${status}` : ""}`, { refetchInterval: 8000 });
  return (
    <>
      <PageHeader icon={Shirt} title="Product Catalog" sub="Commercial product records created from approved designs: SKUs, variants, costs, copy and channel status." />
      <Tabs className="mb-3 w-fit" value={status} onChange={setStatus} items={[{ value: "", label: "All" }, { value: "supplier_mapping", label: "Needs mapping" }, { value: "ready_to_publish", label: "Ready to publish" }, { value: "published", label: "Published" }, { value: "paused", label: "Paused" }]} />
      {q.isLoading ? <Skeleton className="h-64" /> : !q.data?.products.length ? <Empty icon={Shirt} title="No products yet" sub="Products are created automatically when you approve a design." /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b border-line text-left text-xs text-muted">
              <tr><th className="p-3">Product</th><th>SKU</th><th>Status</th><th>Tapstitch</th><th className="text-right">Cost</th><th className="text-right">Price</th><th className="text-right">Profit</th><th className="pl-4">Channels</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {q.data.products.map((p) => (
                <tr key={p.id} className="hover:bg-surface-2/50">
                  <td className="p-3">
                    <Link href={`/products/${p.id}/preview`} className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.imageUrl} alt="" className="h-12 w-10 rounded-md border border-line bg-white object-contain" />
                      <span className="font-medium hover:underline">{p.name}</span>{p.demo && <DemoBadge />}
                    </Link>
                  </td>
                  <td className="font-mono text-xs">{p.sku}</td>
                  <td><StatusBadge status={p.status} /></td>
                  <td><StatusBadge status={p.mapping} /></td>
                  <td className="text-right tabular-nums">{usd(p.productionCost + p.shippingCost)}{!p.costVerified && <span className="text-warn" title="Unverified cost">*</span>}</td>
                  <td className="text-right tabular-nums">{usd(p.retailPrice)}</td>
                  <td className="text-right tabular-nums text-ok">{usd(p.contribution)}</td>
                  <td className="pl-4">
                    <div className="flex flex-wrap gap-1">
                      {p.listings.map((l) => l.liveUrl ? <a key={l.id} href={l.liveUrl} target="_blank" rel="noreferrer"><Badge tone="green">{l.channel}<ExternalLink className="h-2.5 w-2.5" /></Badge></a> : <Badge key={l.id} tone={l.status === "failed" ? "red" : "gray"}>{l.channel}: {l.status.replace("_", " ")}</Badge>)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
