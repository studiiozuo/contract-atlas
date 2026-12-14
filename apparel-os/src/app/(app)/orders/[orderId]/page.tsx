"use client";
import { use } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useApi } from "@/lib/client";
import { Card, CardHeader, Notice, Skeleton, StatusBadge, Badge, DemoBadge } from "@/components/ui";
import type { FulfillmentEvent, Order } from "@/lib/types";
import { ago, usd } from "@/lib/format";

type Item = Order["items"][number] & { imageUrl?: string; tapstitchRef?: string; productionCost?: number; shippingCost?: number };

export default function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = use(params);
  const q = useApi<{ order: Omit<Order, "items"> & { items: Item[] }; events: FulfillmentEvent[] }>(`/api/orders/${orderId}`, { refetchInterval: 15_000 });
  if (q.error) return <Notice tone="red" title="Order not found">{q.error.message}</Notice>;
  if (!q.data) return <Skeleton className="h-96" />;
  const o = q.data.order;
  const cost = o.items.reduce((a, i) => a + i.quantity * ((i.productionCost ?? 0) + (i.shippingCost ?? 0)), 0);
  return (
    <>
      <Link href="/orders" className="mb-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"><ArrowLeft className="h-3 w-3" />Live Orders</Link>
      <div className="mb-4 flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold">Order {o.number}</h1><StatusBadge status={o.status} /><Badge>{o.channel}</Badge>{o.demo && <DemoBadge />}<span className="text-xs text-muted">placed {ago(o.createdAt)} · synced {ago(o.syncedAt)}</span></div>
      {o.exceptions.length > 0 && <Notice tone="red" className="mb-4" title="Fulfillment exception">{o.exceptions.join(" ")} — complete the Tapstitch mapping for these SKUs in <Link className="underline" href="/fulfillment">Fulfillment</Link>, then fulfil this order manually in Tapstitch.</Notice>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Items" />
          <ul className="divide-y divide-line">
            {o.items.map((i, k) => (
              <li key={k} className="flex items-center gap-3 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.imageUrl ? <img src={i.imageUrl} alt="" className="h-14 w-12 rounded border border-line bg-white object-contain" /> : <div className="h-14 w-12 rounded bg-surface-2" />}
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{i.title}</div>
                  <div className="text-xs text-muted">{i.sku} · {[i.color, i.size].filter(Boolean).join(" / ")} · qty {i.quantity}</div>
                  <div className="text-xs">{i.mapped ? <span className="text-ok">Tapstitch {i.tapstitchRef}</span> : <span className="text-bad">No verified Tapstitch mapping</span>}{i.productId && <> · <Link className="text-info" href={`/products/${i.productId}/preview`}>product</Link></>}</div>
                </div>
                <div className="tabular-nums">{usd(i.unitPrice * i.quantity)}</div>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-2 gap-1 border-t border-line p-4 text-sm">
            <dt className="text-muted">Subtotal</dt><dd className="text-right">{usd(o.subtotal)}</dd>
            <dt className="text-muted">Shipping charged</dt><dd className="text-right">{usd(o.shipping)}</dd>
            <dt className="font-medium">Total</dt><dd className="text-right font-semibold">{usd(o.total)} {o.currency}</dd>
            <dt className="text-muted">Est. production + shipping cost</dt><dd className="text-right">{usd(cost)}</dd>
          </dl>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Tracking" />
            <div className="p-4 text-sm">{o.tracking.length ? o.tracking.map((t, k) => <div key={k}>{t.carrier} {t.url ? <a className="inline-flex items-center gap-1 text-info" href={t.url} target="_blank" rel="noreferrer">{t.number}<ExternalLink className="h-3 w-3" /></a> : t.number}</div>) : <span className="text-muted">No tracking yet — Tapstitch adds it to the store order when it ships.</span>}</div>
          </Card>
          <Card>
            <CardHeader title="Fulfillment timeline" />
            <ol className="space-y-3 p-4">
              {q.data.events.map((e) => (
                <li key={e.id} className="flex gap-2 text-sm"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-info" /><div><div>{e.detail}</div><div className="text-[11px] text-muted">{e.type.replace(/_/g, " ")} · {e.source} · {ago(e.at)}</div></div></li>
              ))}
              {!q.data.events.length && <li className="text-sm text-muted">No events yet.</li>}
            </ol>
          </Card>
          <div className="text-xs text-muted">Customer: {o.customerLabel}. Full customer details stay in the sales channel.</div>
        </div>
      </div>
    </>
  );
}
