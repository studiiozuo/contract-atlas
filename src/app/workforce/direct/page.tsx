import Link from "next/link";
import { OrderReply } from "@/components/pw/a-direct";
import { ContractIntake } from "@/components/pw/a-tools";
import { Empty, Kpi, PageTitle, Panel, Tag, ago, td, th, usd } from "@/components/pw/ui";
import { isCollected } from "@/lib/pw/finance";
import { currentStore } from "@/lib/pw/ops";
import { templateById } from "@/lib/pw/pipeline";
import type { Order } from "@/lib/pw/types";
import { loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

const STATUSES: { key: Order["status"]; label: string; tone: "muted" | "violet" | "cyan" | "emerald" | "amber" | "red" }[] = [
  { key: "quote", label: "Quote", tone: "muted" },
  { key: "awaiting_payment", label: "Awaiting payment", tone: "amber" },
  { key: "paid", label: "Paid", tone: "emerald" },
  { key: "in_production", label: "In production", tone: "violet" },
  { key: "delivered", label: "Delivered", tone: "cyan" },
];
const toneOf = (s: Order["status"]) => STATUSES.find((x) => x.key === s)?.tone ?? "red";
const labelOf = (s: Order["status"]) => STATUSES.find((x) => x.key === s)?.label ?? "Cancelled";

export default async function DirectPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const sp = await searchParams;
  const w = await loadWorkspace(await currentStore());
  const support = w.agents.find((a) => a.id === "GROK-008");
  const sales = w.agents.find((a) => a.id === "GROK-007");
  const replier = support && support.enabled && !support.paused ? support : sales;
  const replierActive = !!replier && replier.enabled && !replier.paused;
  const orders = [...w.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const selected = orders.find((o) => o.id === sp.order) ?? orders.find((o) => o.messages.some((m) => m.from === "customer")) ?? orders[0];
  const directContracts = w.contracts.filter((c) => c.marketplace === "direct" || c.marketplace === "pixelspun");
  const pays = w.payments.filter((p) => (p.marketplace === "direct" || p.marketplace === "pixelspun") && isCollected(p));
  const pendingMsgs = w.approvals.filter((a) => a.kind === "client_message" && a.status === "pending");
  const proj = (id?: string) => (id ? w.projects.find((p) => p.id === id) : undefined);

  return (
    <div className="space-y-4">
      <PageTitle
        kicker="Direct Client Operations"
        title="Storefront orders and direct clients"
        sub="Orders placed on the PixelSpun storefront and contracts you agree directly. Agents draft replies; every outgoing client message waits in the Approval Center until you approve it."
        actions={<Link href="/store" target="_blank" className="rounded-lg border border-pw-cyan/40 px-3 py-1.5 text-[12.5px] text-pw-cyan hover:bg-pw-cyan/10">Open storefront ↗</Link>}
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {STATUSES.map((s) => <Kpi key={s.key} label={s.label} value={orders.filter((o) => o.status === s.key).length} tone={s.key === "paid" ? "emerald" : s.key === "in_production" ? "violet" : undefined} />)}
        <Kpi label="Collected (direct)" value={usd(pays.reduce((a, p) => a + p.grossUsd, 0))} tone="emerald" sub={`${pays.length} confirmed payments`} />
      </div>

      <Panel title="Storefront orders" action={<span className="text-[11px] text-pw-muted">{orders.length} total</span>} pad={false}>
        {orders.length === 0 ? <div className="p-4"><Empty title="No storefront orders yet">They appear here when a customer orders on /store.</Empty></div> : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
            <table className="w-full min-w-[720px] text-[12.5px]">
              <thead><tr><th className={th}>Customer</th><th className={th}>Service</th><th className={th}>Quote</th><th className={th}>Status</th><th className={th}>Project</th><th className={th}>Messages</th><th className={th}>Revisions</th><th className={th}>Placed</th></tr></thead>
              <tbody>
                {orders.map((o) => {
                  const p = proj(o.projectId);
                  const unread = o.messages.length && o.messages[o.messages.length - 1].from === "customer";
                  return (
                    <tr key={o.id} className={o.id === selected?.id ? "bg-pw-violet/10" : "hover:bg-pw-panel2/40"}>
                      <td className={td}><Link href={`/workforce/direct?order=${o.id}`} className="font-medium text-pw-fg hover:text-pw-cyan">{o.customerName}</Link></td>
                      <td className={td}>{templateById(o.serviceTemplateId)?.name ?? o.serviceTemplateId}</td>
                      <td className={td}>{usd(o.quoteUsd)}</td>
                      <td className={td}><Tag tone={toneOf(o.status)}>{labelOf(o.status)}</Tag></td>
                      <td className={td}>{p ? <Link href={`/workforce/projects?id=${p.id}`} className="text-pw-cyan">{p.stage.replace(/_/g, " ")}</Link> : <span className="text-pw-muted">—</span>}</td>
                      <td className={td}>{o.messages.length}{unread ? <span className="ml-1.5"><Tag tone="amber">reply needed</Tag></span> : null}</td>
                      <td className={td}>{o.revisionRequests.length}</td>
                      <td className={td}><span className="text-pw-muted">{ago(o.createdAt)}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title={selected ? `Conversation — ${selected.customerName}` : "Conversation"}>
          {!selected ? <Empty title="Select an order" /> : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-pw-muted">
                <Tag tone={toneOf(selected.status)}>{labelOf(selected.status)}</Tag>
                <span>{templateById(selected.serviceTemplateId)?.name}</span>·<span>{usd(selected.quoteUsd)}</span>
                {selected.aiAssistanceConsent && <Tag tone="cyan">AI-assistance consent given</Tag>}
                <Link href={`/portal/${selected.portalToken}`} target="_blank" className="text-pw-cyan">Customer portal ↗</Link>
              </div>
              <details className="rounded-lg border border-pw-line bg-pw-panel2/40 px-3 py-2 text-[12.5px]">
                <summary className="cursor-pointer text-pw-muted">Requirements{selected.references.length ? ` · ${selected.references.length} reference file(s)` : ""}</summary>
                <p className="mt-2 whitespace-pre-wrap">{selected.requirements}</p>
                {selected.references.length > 0 && <ul className="mt-2 text-[11.5px] text-pw-muted">{selected.references.map((r, i) => <li key={i}>{r.name} · {Math.round(r.size / 1024)} KB</li>)}</ul>}
              </details>
              {selected.revisionRequests.length > 0 && (
                <div className="rounded-lg border border-pw-amber/40 bg-pw-amber/10 px-3 py-2 text-[12.5px]">
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-pw-amber">Revision requests</div>
                  <ul className="space-y-1">{selected.revisionRequests.map((r, i) => <li key={i}>{r.body} <span className="text-[11px] text-pw-muted">· {ago(r.at)}</span></li>)}</ul>
                </div>
              )}
              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {selected.messages.length === 0 && <Empty title="No messages yet" />}
                {selected.messages.map((m, i) => (
                  <div key={i} className={m.from === "customer" ? "mr-8 rounded-xl rounded-tl-sm border border-pw-line bg-pw-panel2/60 px-3 py-2" : "ml-8 rounded-xl rounded-tr-sm border border-pw-violet/40 bg-pw-violet/10 px-3 py-2"}>
                    <div className="mb-0.5 text-[10.5px] uppercase tracking-wider text-pw-muted">{m.from === "customer" ? selected.customerName : "PixelSpun"} · {ago(m.at)}</div>
                    <div className="whitespace-pre-wrap text-[12.5px]">{m.body}</div>
                  </div>
                ))}
              </div>
              {pendingMsgs.filter((a) => a.payload.orderId === selected.id).map((a) => (
                <div key={a.id} className="rounded-lg border border-dashed border-pw-amber/50 px-3 py-2 text-[12px]">
                  <span className="text-pw-amber">Awaiting approval:</span> {a.summary} <Link href="/workforce/approvals" className="ml-1 text-pw-cyan">Review →</Link>
                </div>
              ))}
              <OrderReply
                key={selected.id}
                orderId={selected.id}
                customerName={selected.customerName}
                lastCustomerMessage={[...selected.messages].reverse().find((m) => m.from === "customer")?.body}
                agentId={replier?.id ?? "GROK-007"}
                agentLabel={replier ? `${replier.name} (${replier.id})` : "GROK-007"}
                agentActive={replierActive}
              />
            </div>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel title="Direct contract intake">
            <p className="mb-2 text-[12px] text-pw-muted">Record work agreed with a client outside a marketplace (email, call, referral). It enters the production engine; nothing is invoiced or sent automatically.</p>
            <ContractIntake marketplace="direct" submitLabel="Record direct contract" />
          </Panel>
          <Panel title="Direct contracts">
            {directContracts.length === 0 ? <Empty title="No direct contracts recorded" /> : (
              <ul className="divide-y divide-pw-line text-[12.5px]">
                {directContracts.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0"><div className="truncate font-medium">{c.title}</div><div className="text-[11px] text-pw-muted">{c.status.replace(/_/g, " ")} · {ago(c.createdAt)}</div></div>
                    <span className="shrink-0">{usd(c.valueUsd)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
