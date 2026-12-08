"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActiveContract } from "@/lib/types";
import { Badge, Btn, Card, Empty, inputCls, cn } from "./ui";
import { api } from "./client-utils";
import { date, money } from "@/lib/format";

export function ContractsManager({ contracts, opportunities }: { contracts: ActiveContract[]; opportunities: { id: string; title: string; buyer: string }[] }) {
  const router = useRouter();
  const [f, setF] = useState({ opportunityId: "", title: "", buyer: "", awardedValue: "", startDate: "" });
  const [msg, setMsg] = useState("");
  return (
    <div className="space-y-3">
      <Card title="Record an award">
        <div className="flex flex-wrap gap-1.5">
          <select value={f.opportunityId} onChange={(e) => { const o = opportunities.find((x) => x.id === e.target.value); setF({ ...f, opportunityId: e.target.value, title: o?.title ?? f.title, buyer: o?.buyer ?? f.buyer }); }} className={cn(inputCls, "w-64")}>
            <option value="">From pipeline opportunity (optional)…</option>
            {opportunities.map((o) => <option key={o.id} value={o.id}>{o.title.slice(0, 70)}</option>)}
          </select>
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Contract title" className={cn(inputCls, "w-64")} />
          <input value={f.buyer} onChange={(e) => setF({ ...f, buyer: e.target.value })} placeholder="Buyer" className={cn(inputCls, "w-48")} />
          <input value={f.awardedValue} onChange={(e) => setF({ ...f, awardedValue: e.target.value })} type="number" placeholder="Awarded value $" className={cn(inputCls, "w-32")} />
          <input value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} type="date" className={cn(inputCls, "w-auto")} />
          <Btn variant="primary" disabled={!f.title || !f.buyer || !f.awardedValue || !f.startDate} onClick={async () => { try { await api("/api/contracts", "POST", { ...f, awardedValue: Number(f.awardedValue), opportunityId: f.opportunityId || undefined, startDate: new Date(f.startDate).toISOString() }); setMsg("Recorded"); router.refresh(); } catch (e) { setMsg(e instanceof Error ? e.message : "Error"); } }}>Record award</Btn>
          {msg && <span className="text-[11px] text-muted">{msg}</span>}
        </div>
      </Card>
      {contracts.length === 0 && <Empty>No awarded contracts yet.</Empty>}
      {contracts.map((c) => <ContractCard key={c.id} c={c} />)}
    </div>
  );
}

function ContractCard({ c }: { c: ActiveContract }) {
  const router = useRouter();
  const [m, setM] = useState({ title: "", due: "" });
  const [inv, setInv] = useState({ number: "", amount: "", dueAt: "" });
  const patch = (b: unknown) => api(`/api/contracts/${c.id}`, "PATCH", b).then(() => router.refresh());
  const collected = c.invoices.reduce((a, i) => a + (i.paidAt ? i.paidAmount ?? i.amount : 0), 0);
  return (
    <Card title={<span>{c.title} {c.isSample && <Badge tone="warn">sample</Badge>}</span>} action={<span className="text-[11px] text-muted">{c.buyer} · awarded {money(c.awardedValue)} · started {date(c.startDate)}</span>}>
      <div className="grid gap-3 lg:grid-cols-3">
        <div>
          <div className="mb-1 text-[10.5px] font-semibold uppercase text-muted">Milestones & deliverables</div>
          <ul className="space-y-1 text-xs">
            {c.milestones.map((x) => {
              const late = !x.done && new Date(x.due) < new Date();
              return (
                <li key={x.id}><label className="flex items-center gap-1.5"><input type="checkbox" checked={x.done} onChange={() => patch({ toggleMilestone: x.id })} /> <span className={cn(x.done && "line-through text-muted", late && "text-neg")}>{x.title}</span> <span className="text-[10.5px] text-muted">{date(x.due)}</span></label></li>
              );
            })}
          </ul>
          <div className="mt-1 flex gap-1">
            <input value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} placeholder="Milestone" className={inputCls} />
            <input value={m.due} onChange={(e) => setM({ ...m, due: e.target.value })} type="date" className={cn(inputCls, "w-auto")} />
            <Btn disabled={!m.title || !m.due} onClick={() => patch({ addMilestone: { title: m.title, due: new Date(m.due).toISOString() } }).then(() => setM({ title: "", due: "" }))}>+</Btn>
          </div>
        </div>
        <div>
          <div className="mb-1 text-[10.5px] font-semibold uppercase text-muted">Invoices & payments</div>
          <ul className="space-y-1 text-xs">
            {c.invoices.map((i) => {
              const late = !i.paidAt && new Date(i.dueAt) < new Date();
              return (
                <li key={i.id} className="flex items-center justify-between gap-1">
                  <span>{i.number} · {money(i.amount)} · due {date(i.dueAt)}</span>
                  {i.paidAt ? <Badge tone="pos">paid {date(i.paidAt)}</Badge> : <span className="flex items-center gap-1">{late && <Badge tone="neg">overdue</Badge>}<Btn onClick={() => { const v = prompt("Amount received", String(i.amount)); if (v) patch({ payInvoice: { id: i.id, paidAmount: Number(v) } }); }}>Record payment</Btn></span>}
                </li>
              );
            })}
          </ul>
          <div className="mt-1 flex gap-1">
            <input value={inv.number} onChange={(e) => setInv({ ...inv, number: e.target.value })} placeholder="Invoice #" className={cn(inputCls, "w-20")} />
            <input value={inv.amount} onChange={(e) => setInv({ ...inv, amount: e.target.value })} type="number" placeholder="$" className={cn(inputCls, "w-20")} />
            <input value={inv.dueAt} onChange={(e) => setInv({ ...inv, dueAt: e.target.value })} type="date" className={cn(inputCls, "w-auto")} />
            <Btn disabled={!inv.number || !inv.amount || !inv.dueAt} onClick={() => patch({ addInvoice: { number: inv.number, amount: Number(inv.amount), issuedAt: new Date().toISOString(), dueAt: new Date(inv.dueAt).toISOString() } }).then(() => setInv({ number: "", amount: "", dueAt: "" }))}>+</Btn>
          </div>
        </div>
        <div className="text-xs">
          <div className="mb-1 text-[10.5px] font-semibold uppercase text-muted">Financials</div>
          <div>Collected: <b className="text-pos">{money(collected)}</b> of {money(c.awardedValue)}</div>
          <label className="mt-1 flex items-center gap-1">Costs incurred <input type="number" defaultValue={c.costsIncurred} onBlur={(e) => patch({ costsIncurred: Number(e.target.value) })} className={cn(inputCls, "w-28")} /></label>
          <div className="mt-1">Realized profit: <b>{money(collected - c.costsIncurred)}</b></div>
          <textarea defaultValue={c.notes} onBlur={(e) => patch({ notes: e.target.value })} placeholder="Notes, supplier performance…" rows={3} className={cn(inputCls, "mt-1")} />
        </div>
      </div>
    </Card>
  );
}
