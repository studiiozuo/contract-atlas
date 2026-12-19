// Customer portal. Access by unguessable token only; shows exactly one order and nothing about other customers.
import Link from "next/link";
import { notFound } from "next/navigation";
import { PortalMessageForm } from "@/components/pw/a-portal";
import { templateById } from "@/lib/pw/pipeline";
import { storeFor } from "@/lib/pw/store";
import type { Deliverable, Order, Project } from "@/lib/pw/types";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

const STATUS: Record<Order["status"], { label: string; cls: string; note: string }> = {
  quote: { label: "Quote requested", cls: "border-pw-line text-pw-muted", note: "We'll review your requirements and send a payment link. Production starts after payment." },
  awaiting_payment: { label: "Awaiting payment", cls: "border-pw-amber/50 text-pw-amber", note: "Production starts once payment is confirmed by Stripe." },
  paid: { label: "Paid", cls: "border-pw-emerald/50 text-pw-emerald", note: "Payment confirmed. Your order is being scheduled for production." },
  in_production: { label: "In production", cls: "border-pw-violet/50 text-pw-violet-hi", note: "Our agents are working on your order. Every deliverable is reviewed by a person before delivery." },
  delivered: { label: "Delivered", cls: "border-pw-cyan/50 text-pw-cyan", note: "Your deliverables are below. Request a revision if anything needs to change." },
  cancelled: { label: "Cancelled", cls: "border-pw-red/50 text-pw-red", note: "This order was cancelled." },
};

const fmt = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function findOrder(token: string) {
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(token)) return null;
  for (const env of ["live", "demo"] as const) {
    const store = storeFor(env);
    const order = (await store.list<Order>("orders")).find((o) => o.portalToken === token);
    if (order) {
      const project = order.projectId ? await store.get<Project>("projects", order.projectId) : null;
      const deliverables = project && (project.stage === "delivered" || project.stage === "paid")
        ? (await store.list<Deliverable>("deliverables")).filter((d) => d.projectId === project.id && (d.kind === "final" || d.kind === "documentation"))
        : [];
      return { env, order, project, deliverables };
    }
  }
  return null;
}

export default async function PortalPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ paid?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const found = await findOrder(token);
  if (!found) notFound();
  const { env, order, project, deliverables } = found;
  const t = templateById(order.serviceTemplateId);
  const st = STATUS[order.status];

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between gap-3 py-5">
        <Link href="/store" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-pw-violet to-pw-cyan font-display text-[13px] font-bold text-pw-ink">PS</span>
          <span className="leading-tight">
            <span className="block font-display text-[15px] font-bold tracking-[0.14em]">PIXELSPUN</span>
            <span className="block text-[10px] font-semibold tracking-[0.18em] text-pw-cyan">CUSTOMER PORTAL</span>
          </span>
        </Link>
        <span className="text-[11px] text-pw-muted">Keep this link private</span>
      </header>

      {env === "demo" && <div className="mb-3 rounded-xl border border-pw-amber/40 bg-pw-amber/10 px-4 py-2 text-[12px] text-pw-amber">Demonstration order — sample data and simulated output, not a real customer order.</div>}
      {sp.paid && order.status !== "paid" && order.status !== "in_production" && order.status !== "delivered" && (
        <div className="mb-3 rounded-xl border border-pw-cyan/40 bg-pw-cyan/10 px-4 py-2.5 text-[13px] text-pw-cyan">Payment received — confirmation arrives when Stripe confirms it. This page updates once it does.</div>
      )}

      <section className="rounded-2xl border border-pw-line bg-pw-panel/80 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-pw-muted">Order for {order.customerName}</div>
            <h1 className="mt-1 font-display text-[24px] font-bold leading-tight">{t?.name ?? "Custom service"}</h1>
            <div className="mt-1 text-[13px] text-pw-muted">${order.quoteUsd.toLocaleString()} · placed {fmt(order.createdAt)}{t ? ` · ~${t.deliveryDays} days estimated` : ""}</div>
          </div>
          <span className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${st.cls}`}>{st.label}</span>
        </div>
        <p className="mt-3 text-[13px] text-pw-muted">{st.note}</p>
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[1fr_1.3fr]">
        <section className="rounded-2xl border border-pw-line bg-pw-panel/80 p-4">
          <h2 className="mb-3 font-display text-[15px] font-semibold">Timeline</h2>
          <ol className="relative space-y-3 border-l border-pw-line pl-4">
            <li className="relative"><span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-pw-cyan" /><div className="text-[12.5px]">Order placed</div><div className="text-[11px] text-pw-muted">{fmt(order.createdAt)}</div></li>
            {(project?.timeline ?? []).map((e, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-pw-violet" />
                <div className="text-[12.5px] capitalize">{e.stage.replace(/_/g, " ")}</div>
                <div className="text-[11.5px] text-pw-muted">{e.note}</div>
                <div className="text-[11px] text-pw-muted">{fmt(e.at)}</div>
              </li>
            ))}
            {!project && <li className="relative text-[12px] text-pw-muted"><span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border border-pw-line bg-pw-bg" />Production steps appear here once your order starts.</li>}
          </ol>
        </section>

        <section className="rounded-2xl border border-pw-line bg-pw-panel/80 p-4">
          <h2 className="mb-3 font-display text-[15px] font-semibold">Deliverables</h2>
          {deliverables.length === 0 ? (
            <p className="text-[12.5px] text-pw-muted">Deliverables appear here after they pass quality review and are approved for delivery.</p>
          ) : (
            <div className="space-y-3">
              {deliverables.map((d) => (
                <details key={d.id} className="rounded-xl border border-pw-line bg-pw-panel2/50" open={deliverables.length === 1}>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-[13px] font-medium">
                    {d.title}
                    <span className="text-[10.5px] uppercase tracking-wider text-pw-muted">{d.kind} · v{d.version}</span>
                    {d.simulated && <span className="rounded border border-pw-amber/50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-pw-amber">Simulated</span>}
                  </summary>
                  <pre className="max-h-96 overflow-auto whitespace-pre-wrap border-t border-pw-line px-3 py-2 font-pw text-[12.5px] leading-relaxed">{d.content}</pre>
                </details>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="mt-4 rounded-2xl border border-pw-line bg-pw-panel/80 p-4 sm:p-6">
        <h2 className="mb-3 font-display text-[15px] font-semibold">Messages</h2>
        <div className="space-y-2">
          {order.messages.length === 0 && <p className="text-[12.5px] text-pw-muted">No messages yet.</p>}
          {order.messages.map((m, i) => (
            <div key={i} className={m.from === "customer" ? "ml-6 rounded-xl rounded-tr-sm border border-pw-violet/40 bg-pw-violet/10 px-3 py-2 sm:ml-16" : "mr-6 rounded-xl rounded-tl-sm border border-pw-line bg-pw-panel2/60 px-3 py-2 sm:mr-16"}>
              <div className="mb-0.5 text-[10.5px] uppercase tracking-wider text-pw-muted">{m.from === "customer" ? "You" : "PixelSpun"} · {fmt(m.at)}</div>
              <div className="whitespace-pre-wrap text-[13px]">{m.body}</div>
            </div>
          ))}
        </div>
        {order.status !== "cancelled" && <PortalMessageForm token={token} canRevise={order.status === "delivered" || order.status === "in_production"} />}
      </section>
      <p className="mt-4 text-center text-[11px] text-pw-muted">Replies from PixelSpun are reviewed by a person before they are sent.</p>
    </div>
  );
}
