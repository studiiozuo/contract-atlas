"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Btn, inputCls } from "./ui";
import { api } from "./client-utils";

export function NewOpportunityButton({ defaultBuyerType }: { defaultBuyerType?: string }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const router = useRouter();
  if (!open) return <Btn onClick={() => setOpen(true)}>+ Add opportunity</Btn>;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/50 p-4" onClick={() => setOpen(false)}>
      <form
        className="w-full max-w-lg space-y-2 rounded-md border border-line bg-panel p-4"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const v = (k: string) => (fd.get(k) as string) || undefined;
          try {
            const o = await api<{ id: string }>("/api/opportunities", "POST", {
              title: v("title"),
              buyer: v("buyer"),
              buyerType: v("buyerType"),
              verificationClass: v("verificationClass"),
              sourceUrl: v("sourceUrl"),
              solicitationNumber: v("solicitationNumber"),
              deadline: v("deadline"),
              naics: v("naics"),
              category: v("category") ?? "General",
              setAside: v("setAside"),
              description: v("description") ?? "",
              publishedValue: v("publishedValue") ? Number(v("publishedValue")) : undefined,
            });
            router.push(`/opportunities/${o.id}`);
          } catch (e) {
            setErr(e instanceof Error ? e.message : String(e));
          }
        }}
      >
        <div className="text-sm font-semibold">Add opportunity</div>
        <p className="text-[11px] text-muted">For opportunities found outside the automated scouts (e.g. a vendor invitation). Verified open requires the official source URL.</p>
        <input name="title" required placeholder="Title" className={inputCls} />
        <div className="grid grid-cols-2 gap-2">
          <input name="buyer" required placeholder="Buyer" className={inputCls} />
          <select name="buyerType" defaultValue={defaultBuyerType ?? "federal"} className={inputCls}>
            {["federal", "defense", "state", "municipal", "corporate", "international"].map((t) => <option key={t}>{t}</option>)}
          </select>
          <select name="verificationClass" defaultValue="prospect_lead" className={inputCls}>
            <option value="verified_open">Verified open solicitation</option>
            <option value="prospect_lead">Unverified lead</option>
            <option value="supplier_registration">Supplier program</option>
            <option value="predicted">Prediction</option>
          </select>
          <input name="sourceUrl" type="url" placeholder="Official source URL" className={inputCls} />
          <input name="solicitationNumber" placeholder="Solicitation #" className={inputCls} />
          <input name="deadline" type="datetime-local" className={inputCls} />
          <input name="naics" placeholder="NAICS" className={inputCls} />
          <input name="category" placeholder="Category" className={inputCls} />
          <input name="setAside" placeholder="Set-aside code (SBA, 8A…)" className={inputCls} />
          <input name="publishedValue" type="number" placeholder="Published value $" className={inputCls} />
        </div>
        <textarea name="description" rows={4} placeholder="Description / scope" className={inputCls} />
        {err && <div className="text-xs text-neg">{err}</div>}
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
          <Btn type="submit" variant="primary">Create</Btn>
        </div>
      </form>
    </div>
  );
}
