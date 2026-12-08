"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Supplier } from "@/lib/types";
import { Badge, Btn, Card, Empty, inputCls, cn } from "./ui";
import { api } from "./client-utils";
import { date, money } from "@/lib/format";

export function SupplierManager({ suppliers, opportunities, focus }: { suppliers: Supplier[]; opportunities: { id: string; title: string }[]; focus?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [ver, setVer] = useState("");
  const [sel, setSel] = useState<string | undefined>(focus);
  const [adding, setAdding] = useState(false);
  const list = useMemo(() => suppliers.filter((s) => (!ver || s.verification === ver) && `${s.name} ${s.products.join(" ")} ${s.location} ${s.naicsCodes.join(" ")}`.toLowerCase().includes(q.toLowerCase())), [suppliers, q, ver]);
  const s = suppliers.find((x) => x.id === sel);
  return (
    <div className="grid gap-3 xl:grid-cols-[1fr_420px]">
      <Card title={`Suppliers (${list.length})`} action={<Btn onClick={() => setAdding(true)}>+ Add supplier</Btn>} dense>
        <div className="flex gap-1.5 border-b border-line p-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, product, location, NAICS" className={cn(inputCls, "w-72")} />
          <select value={ver} onChange={(e) => setVer(e.target.value)} className={cn(inputCls, "w-auto")}>
            <option value="">All statuses</option>
            <option value="unverified">Unverified</option>
            <option value="contacted">Contacted</option>
            <option value="verified">Verified</option>
          </select>
        </div>
        {list.length ? (
          <table className="w-full text-xs">
            <thead className="text-left text-[10.5px] uppercase text-muted">
              <tr className="border-b border-line"><th className="px-3 py-1.5">Company</th><th>Products</th><th>Location</th><th>Lead time</th><th>Quotes</th><th>Status</th></tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id} onClick={() => setSel(x.id)} className={cn("cursor-pointer border-b border-line/60 hover:bg-panel-2", sel === x.id && "bg-panel-2")}>
                  <td className="px-3 py-1.5 font-medium">{x.name}{x.website && <div className="text-[10.5px] text-muted">{x.website}</div>}</td>
                  <td className="max-w-[200px]"><span className="line-clamp-2">{x.products.join(", ")}</span></td>
                  <td>{x.location}</td>
                  <td>{x.leadTimeDays ? `${x.leadTimeDays}d` : "—"}</td>
                  <td>{x.quotes.length}</td>
                  <td><Badge tone={x.verification === "verified" ? "pos" : x.verification === "contacted" ? "accent" : "warn"}>{x.verification}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-3"><Empty>No suppliers. Add one or run Supplier Intelligence on an opportunity.</Empty></div>
        )}
      </Card>
      <div>
        {adding && <AddSupplier onDone={() => { setAdding(false); router.refresh(); }} />}
        {s && !adding && <SupplierDetail s={s} opportunities={opportunities} />}
      </div>
    </div>
  );
}

function AddSupplier({ onDone }: { onDone: () => void }) {
  const [err, setErr] = useState("");
  return (
    <Card title="Add supplier">
      <form
        className="space-y-1.5"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const g = (k: string) => (fd.get(k) as string) || undefined;
          try {
            await api("/api/suppliers", "POST", {
              name: g("name"), website: g("website"), contactEmail: g("email"), contactPhone: g("phone"), quoteRequestMethod: g("quote"),
              products: (g("products") ?? "").split(",").map((x) => x.trim()).filter(Boolean),
              naicsCodes: (g("naics") ?? "").split(",").map((x) => x.trim()).filter(Boolean),
              location: g("location") ?? "", capacity: g("capacity"), leadTimeDays: g("lead") ? Number(g("lead")) : undefined, minimumOrder: g("moq"),
              certifications: (g("certs") ?? "").split(",").map((x) => x.trim()).filter(Boolean), experience: g("experience"),
            });
            onDone();
          } catch (e) {
            setErr(e instanceof Error ? e.message : "Error");
          }
        }}
      >
        {[["name", "Company name *"], ["website", "Website"], ["email", "Public business email"], ["phone", "Phone"], ["quote", "How to request a quote"], ["products", "Products/services (comma separated)"], ["naics", "NAICS (comma separated)"], ["location", "Location"], ["capacity", "Manufacturing capacity"], ["lead", "Lead time (days)"], ["moq", "Minimum order"], ["certs", "Certifications (comma separated)"], ["experience", "Relevant experience"]].map(([n, p]) => (
          <input key={n} name={n} required={n === "name"} placeholder={p} className={inputCls} />
        ))}
        {err && <div className="text-xs text-neg">{err}</div>}
        <div className="flex gap-2"><Btn type="submit" variant="primary">Save</Btn><Btn onClick={onDone}>Cancel</Btn></div>
      </form>
    </Card>
  );
}

function SupplierDetail({ s, opportunities }: { s: Supplier; opportunities: { id: string; title: string }[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [q, setQ] = useState({ opportunityId: "", item: "", unitPrice: "", quantity: "", leadTimeDays: "", verified: false, validUntil: "" });
  const [comm, setComm] = useState({ channel: "email", summary: "" });
  const patch = async (body: unknown, done: string) => {
    try {
      await api(`/api/suppliers/${s.id}`, "PATCH", body);
      setMsg(done);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
    }
  };
  return (
    <Card title={s.name} action={<Btn variant="danger" onClick={() => confirm(`Delete ${s.name}?`) && api(`/api/suppliers/${s.id}`, "DELETE").then(() => router.refresh())}>Delete</Btn>}>
      <div className="space-y-1 text-xs">
        <div>{s.products.join(", ")}</div>
        <div className="text-muted">{s.location} · NAICS {s.naicsCodes.join(", ") || "—"} · MOQ {s.minimumOrder ?? "—"} · capacity {s.capacity ?? "—"}</div>
        <div className="text-muted">Contact: {s.contactEmail ?? "—"} {s.contactPhone ?? ""} · Quote route: {s.quoteRequestMethod ?? "—"}</div>
        <div className="text-muted">Certifications: {s.certifications.join(", ") || "none recorded"}</div>
        {s.website && <a href={s.website.startsWith("http") ? s.website : `https://${s.website}`} target="_blank" rel="noreferrer" className="text-accent">{s.website}</a>}
        <div className="text-[10.5px] text-muted">Source: {s.source.startsWith("http") ? <a className="text-accent" href={s.source} target="_blank" rel="noreferrer">{s.source}</a> : s.source}</div>
        <div className="flex items-center gap-1.5 pt-1">
          Verification:
          {(["unverified", "contacted", "verified"] as const).map((v) => <Btn key={v} variant={s.verification === v ? "primary" : "default"} onClick={() => patch({ verification: v }, "Updated")}>{v}</Btn>)}
        </div>
      </div>
      <div className="mt-3 text-[10.5px] font-semibold uppercase tracking-wider text-muted">Quotations</div>
      {s.quotes.length ? (
        <ul className="text-xs">
          {s.quotes.map((x) => <li key={x.id}>{x.item}: {money(x.unitPrice)} × {x.quantity.toLocaleString()} · {x.leadTimeDays}d · {date(x.receivedAt)} {x.verified ? <Badge tone="pos">written quote</Badge> : <Badge tone="warn">unverified</Badge>}</li>)}
        </ul>
      ) : <div className="text-[11px] text-muted">None</div>}
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <select value={q.opportunityId} onChange={(e) => setQ({ ...q, opportunityId: e.target.value })} className={cn(inputCls, "col-span-2")}>
          <option value="">For opportunity (applies cost to its financial model)…</option>
          {opportunities.map((o) => <option key={o.id} value={o.id}>{o.title.slice(0, 80)}</option>)}
        </select>
        <input value={q.item} onChange={(e) => setQ({ ...q, item: e.target.value })} placeholder="Item" className={cn(inputCls, "col-span-2")} />
        <input value={q.unitPrice} onChange={(e) => setQ({ ...q, unitPrice: e.target.value })} placeholder="Unit price $" type="number" step="any" className={inputCls} />
        <input value={q.quantity} onChange={(e) => setQ({ ...q, quantity: e.target.value })} placeholder="Quantity" type="number" className={inputCls} />
        <input value={q.leadTimeDays} onChange={(e) => setQ({ ...q, leadTimeDays: e.target.value })} placeholder="Lead time days" type="number" className={inputCls} />
        <input value={q.validUntil} onChange={(e) => setQ({ ...q, validUntil: e.target.value })} type="date" className={inputCls} title="Valid until" />
        <label className="col-span-2 flex items-center gap-1 text-xs"><input type="checkbox" checked={q.verified} onChange={(e) => setQ({ ...q, verified: e.target.checked })} /> I received this as a written quotation</label>
      </div>
      <Btn
        className="mt-1"
        disabled={!q.item || !q.unitPrice || !q.quantity}
        onClick={() => patch({ addQuote: { opportunityId: q.opportunityId || undefined, item: q.item, unitPrice: Number(q.unitPrice), quantity: Number(q.quantity), leadTimeDays: Number(q.leadTimeDays || 0), validUntil: q.validUntil || undefined, verified: q.verified } }, "Quote recorded")}
      >
        Record quote
      </Btn>
      <div className="mt-3 text-[10.5px] font-semibold uppercase tracking-wider text-muted">Communication history</div>
      <ul className="text-xs text-muted">{s.communications.map((c, i) => <li key={i}>{date(c.at)} · {c.channel}: {c.summary}</li>)}</ul>
      <div className="mt-1 flex gap-1.5">
        <select value={comm.channel} onChange={(e) => setComm({ ...comm, channel: e.target.value })} className={cn(inputCls, "w-24")}><option>email</option><option>phone</option><option>portal</option><option>meeting</option></select>
        <input value={comm.summary} onChange={(e) => setComm({ ...comm, summary: e.target.value })} placeholder="Summary" className={inputCls} />
        <Btn disabled={!comm.summary} onClick={() => patch({ addCommunication: comm }, "Logged").then(() => setComm({ ...comm, summary: "" }))}>Log</Btn>
      </div>
      {msg && <div className="mt-1 text-[11px] text-muted">{msg}</div>}
    </Card>
  );
}
