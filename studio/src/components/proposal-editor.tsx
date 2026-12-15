"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { clsx } from "clsx";
import type { Proposal } from "@/lib/types";
import { api, btn, inputCls, labelCls, Spinner } from "./client";

/** Operator review of a proposal: edit scope, line items, cost estimate and body; then approve. */
export function ProposalEditor({ p }: { p: Proposal }) {
  const router = useRouter();
  const [title, setTitle] = useState(p.title);
  const [items, setItems] = useState(p.lineItems.map((li) => ({ ...li })));
  const [cost, setCost] = useState(p.estCostUsd);
  const [body, setBody] = useState(p.body);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const price = items.reduce((s, i) => s + (Number(i.amountUsd) || 0), 0);
  const gp = price - cost;
  const editable = p.status === "draft";
  return (
    <div className="space-y-3">
      <label className="block"><span className={labelCls}>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} disabled={!editable} className={inputCls} /></label>
      <div>
        <span className={labelCls}>Line items</span>
        <div className="space-y-1.5">
          {items.map((li, i) => (
            <div key={i} className="flex gap-2">
              <input value={li.label} disabled={!editable} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} className={inputCls} />
              <input type="number" value={li.amountUsd} disabled={!editable} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, amountUsd: Number(e.target.value) } : x)))} className={`${inputCls} w-32 text-right`} />
              {editable && <button type="button" aria-label="Remove line" onClick={() => setItems(items.filter((_, j) => j !== i))} className="px-2 text-slate-400 hover:text-red-600">✕</button>}
            </div>
          ))}
        </div>
        {editable && <button type="button" onClick={() => setItems([...items, { label: "Additional item", amountUsd: 0 }])} className="mt-1.5 text-[12.5px] text-blue-600">+ Add line</button>}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><span className={labelCls}>Price</span><div className="num text-[18px] font-semibold">${price.toLocaleString()}</div></div>
        <label><span className={labelCls}>Est. production cost</span><input type="number" value={cost} disabled={!editable} onChange={(e) => setCost(Number(e.target.value))} className={inputCls} /></label>
        <div><span className={labelCls}>Gross profit (est.)</span><div className={clsx("num text-[18px] font-semibold", gp < 0 && "text-red-600")}>${gp.toLocaleString()}</div></div>
        <div><span className={labelCls}>Margin (est.)</span><div className="num text-[18px] font-semibold">{price > 0 ? Math.round((gp / price) * 100) : 0}%</div></div>
      </div>
      <label className="block"><span className={labelCls}>Proposal body (Markdown)</span><textarea value={body} onChange={(e) => setBody(e.target.value)} disabled={!editable} rows={22} className={`${inputCls} font-mono text-[12.5px] leading-relaxed`} /></label>
      {editable && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} className={clsx(btn.base, btn.primary)} onClick={async () => {
            setBusy(true); setErr(null); setSaved(false);
            try { await api(`/api/proposals/${p.id}`, "PATCH", { op: "save", title, lineItems: items, estCostUsd: cost, body }); setSaved(true); router.refresh(); }
            catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
          }}>{busy && <Spinner />}Save changes</button>
          {saved && <span className="text-[12.5px] text-emerald-700">Saved</span>}
          {err && <span className="text-[12.5px] text-red-600">{err}</span>}
        </div>
      )}
    </div>
  );
}
