"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Inbox, RefreshCw, ShoppingBag, Plus } from "lucide-react";
import { toast } from "sonner";
import { api, useAction, useApi, copyText } from "@/lib/client";
import { Badge, Button, Card, CardHeader, Empty, Field, Input, Modal, PageHeader, Select, Skeleton, StatusBadge, Tabs, Textarea, DemoBadge } from "@/components/ui";
import type { CustomerInquiry, Order } from "@/lib/types";
import { ago, usd } from "@/lib/format";

function OrdersInner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState<"orders" | "inbox">(sp.get("tab") === "inbox" ? "inbox" : "orders");
  const [status, setStatus] = useState(sp.get("status") ?? "");
  const q = useApi<{ orders: Order[]; inquiries: CustomerInquiry[] }>(`/api/orders${status ? `?status=${status}` : ""}`, { refetchInterval: 10_000 });
  const sync = useAction(() => api("/api/orders", { body: { action: "sync" } }), { success: "Order sync queued — results appear here shortly" });
  const [add, setAdd] = useState(false);
  return (
    <>
      <PageHeader icon={ShoppingBag} title="Live Orders" sub="Orders synced from Etsy, WooCommerce and Shopify (hourly, on webhook, or on demand). Duplicate orders are prevented by channel + order ID. Customer details stay minimal (initials and region only)." actions={<Button variant="primary" loading={sync.isPending} onClick={() => sync.mutate(undefined as never)}><RefreshCw className="h-4 w-4" />Sync now</Button>} />
      <Tabs className="mb-3 w-fit" value={tab} onChange={setTab} items={[{ value: "orders", label: "Orders", count: q.data?.orders.length }, { value: "inbox", label: "Customer inbox", count: q.data?.inquiries.filter((i) => ["new", "drafted", "escalated"].includes(i.status)).length }]} />
      {tab === "orders" ? (
        <>
          <Tabs className="mb-3 w-fit" value={status} onChange={setStatus} items={["", "paid", "in_production", "shipped", "delivered", "exception", "refunded"].map((s) => ({ value: s, label: s ? s.replace("_", " ") : "All" }))} />
          {q.isLoading ? <Skeleton className="h-64" /> : !q.data?.orders.length ? <Empty icon={ShoppingBag} title="No orders yet" sub="Connect a store in Integrations. Orders are never invented — this list only shows what the channels return." /> : (
            <Card className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-sm">
                <thead className="border-b border-line text-left text-xs text-muted"><tr><th className="p-3">Order</th><th>Channel</th><th>Customer</th><th>Items</th><th>Status</th><th>Tracking</th><th className="pr-3 text-right">Total</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {q.data.orders.map((o) => (
                    <tr key={o.id} className="hover:bg-surface-2/50">
                      <td className="p-3"><Link href={`/orders/${o.id}`} className="font-medium hover:underline">{o.number}</Link> {o.demo && <DemoBadge />}<div className="text-[11px] text-muted">{ago(o.createdAt)}</div></td>
                      <td className="capitalize">{o.channel}</td>
                      <td className="text-muted">{o.customerLabel}</td>
                      <td>{o.items.reduce((a, i) => a + i.quantity, 0)}</td>
                      <td><StatusBadge status={o.status} />{o.exceptions.length > 0 && <div className="max-w-[200px] truncate text-[11px] text-bad">{o.exceptions[0]}</div>}</td>
                      <td className="text-xs">{o.tracking[0]?.url ? <a className="text-info" href={o.tracking[0].url} target="_blank" rel="noreferrer">{o.tracking[0].number}</a> : o.tracking[0]?.number ?? "—"}</td>
                      <td className="pr-3 text-right tabular-nums">{usd(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      ) : (
        <>
          <div className="mb-3 flex gap-2"><Button variant="outline" onClick={() => setAdd(true)}><Plus className="h-4 w-4" />Log an inquiry</Button><Button variant="outline" onClick={async () => { await api("/api/orders", { body: { action: "triage" } }); toast.success("Customer Experience agent is triaging"); }}>Triage now</Button></div>
          {!q.data?.inquiries.length ? <Empty icon={Inbox} title="No customer inquiries" sub="Paste customer messages from your channels' inboxes; the Customer Experience agent drafts replies and escalates refunds, disputes and damage claims to you." /> : (
            <div className="space-y-3">{q.data.inquiries.map((i) => <InquiryCard key={i.id} i={i} />)}</div>
          )}
          <AddInquiry open={add} onOpenChange={setAdd} orders={q.data?.orders ?? []} />
        </>
      )}
    </>
  );
}

function InquiryCard({ i }: { i: CustomerInquiry }) {
  const [reply, setReply] = useState(i.draftReply ?? "");
  const act = useAction((action: string) => api("/api/orders", { body: { action, id: i.id, reply } }), { success: "Updated" });
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2">{i.subject} <StatusBadge status={i.status} /><Badge>{i.category.replace("_", " ")}</Badge>{i.demo && <DemoBadge />}</span>} sub={`${i.channel} · ${ago(i.createdAt)}${i.orderId ? ` · order ${i.orderId}` : ""}`} />
      <div className="grid gap-3 p-4 md:grid-cols-2">
        <p className="whitespace-pre-wrap text-sm text-muted">{i.message}</p>
        <div className="space-y-2">
          {i.escalationReason && <div className="text-xs font-medium text-warn">Escalated: {i.escalationReason}</div>}
          <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Draft reply" />
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" onClick={() => copyText(reply, "Reply copied — paste it into the channel inbox")}>Copy reply</Button>
            <Button size="sm" variant="primary" onClick={() => act.mutate("reply")}>Mark sent</Button>
            <Button size="sm" variant="ghost" onClick={() => act.mutate("resolve")}>Resolve</Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
function AddInquiry({ open, onOpenChange, orders }: { open: boolean; onOpenChange: (v: boolean) => void; orders: Order[] }) {
  const [f, setF] = useState({ subject: "", message: "", channel: "email", orderId: "" });
  const add = useAction(() => api("/api/orders", { body: { action: "add_inquiry", inquiry: { ...f, orderId: f.orderId || undefined } } }), { success: "Inquiry logged — triage queued", onDone: () => onOpenChange(false) });
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Log a customer inquiry" description="Do not paste payment details or full addresses." footer={<><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="primary" loading={add.isPending} onClick={() => add.mutate(undefined as never)}>Save</Button></>}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Channel"><Select value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })}><option>email</option><option>etsy</option><option>shopify</option><option>woocommerce</option></Select></Field>
          <Field label="Order"><Select value={f.orderId} onChange={(e) => setF({ ...f, orderId: e.target.value })}><option value="">—</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.number}</option>)}</Select></Field>
        </div>
        <Field label="Subject"><Input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
        <Field label="Message"><Textarea value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
export default function OrdersPage() {
  return <Suspense><OrdersInner /></Suspense>;
}
