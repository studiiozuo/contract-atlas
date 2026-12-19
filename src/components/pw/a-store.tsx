"use client";
// Public storefront: browse services, choose a package, submit requirements + references with explicit AI-assistance consent.
import { useState } from "react";
import { btn, cx, input } from "./ui";

export interface StoreService { id: string; name: string; priceUsd: number; category: string; deliveryDays: number; includes: string[] }

const MAX_FILES = 3;
const MAX_BYTES = 1_000_000;

type Ref = { name: string; size: number; dataUrl: string };

function readFile(f: File): Promise<Ref> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: f.name.slice(0, 200), size: f.size, dataUrl: String(r.result) });
    r.onerror = () => reject(new Error(`Could not read ${f.name}`));
    r.readAsDataURL(f);
  });
}

export function StoreClient({ services, initialService, paymentsEnabled }: { services: StoreService[]; initialService?: string; paymentsEnabled: boolean }) {
  const [sel, setSel] = useState<string | null>(services.some((s) => s.id === initialService) ? initialService! : null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [req, setReq] = useState("");
  const [refs, setRefs] = useState<Ref[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = services.find((s) => s.id === sel);

  const addFiles = async (list: FileList | null) => {
    setError(null);
    if (!list) return;
    const files = Array.from(list);
    if (refs.length + files.length > MAX_FILES) return setError(`Up to ${MAX_FILES} reference files.`);
    const big = files.find((f) => f.size > MAX_BYTES);
    if (big) return setError(`${big.name} is larger than 1 MB.`);
    try { setRefs([...refs, ...(await Promise.all(files.map(readFile)))]); } catch (e) { setError((e as Error).message); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosen) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/store/order", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ serviceTemplateId: chosen.id, customerName: name.trim(), customerEmail: email.trim(), requirements: req.trim(), aiAssistanceConsent: consent, references: refs }),
      });
      const j = (await res.json().catch(() => ({}))) as { portal?: string; checkoutUrl?: string | null; error?: string };
      if (!res.ok || !j.portal) throw new Error(j.error ?? "Could not place the order. Please try again.");
      window.location.href = j.checkoutUrl || j.portal;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const valid = !!chosen && name.trim().length >= 2 && /\S+@\S+\.\S+/.test(email) && req.trim().length >= 20 && consent;

  return (
    <div id="services" className="scroll-mt-4">
      <h2 className="mb-3 font-display text-[22px] font-bold">Services</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((s) => {
          const on = s.id === sel;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => { setSel(s.id); setTimeout(() => document.getElementById("order")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }}
              className={cx("group flex flex-col rounded-2xl border p-4 text-left transition", on ? "border-pw-violet bg-pw-violet/10 pw-glow" : "border-pw-line bg-pw-panel/70 hover:border-pw-violet/50")}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-pw-cyan">{s.category}</div>
                  <div className="mt-1 font-display text-[17px] font-semibold leading-tight">{s.name}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-display text-[22px] font-bold">${s.priceUsd.toLocaleString()}</div>
                  <div className="text-[11px] text-pw-muted">~{s.deliveryDays} days</div>
                </div>
              </div>
              <ul className="mt-3 flex-1 space-y-1 text-[12.5px] text-pw-muted">
                {s.includes.map((i) => <li key={i} className="flex gap-2"><span className="text-pw-violet-hi">▸</span>{i}</li>)}
              </ul>
              <span className={cx("mt-4 rounded-lg px-3 py-1.5 text-center text-[12.5px] font-semibold", on ? "bg-pw-violet text-pw-ink" : "border border-pw-line text-pw-fg group-hover:border-pw-violet/60")}>{on ? "Selected" : "Select package"}</span>
            </button>
          );
        })}
      </div>

      <form id="order" onSubmit={submit} className="mt-8 scroll-mt-4 rounded-2xl border border-pw-line bg-pw-panel/80 p-4 sm:p-6">
        <h2 className="font-display text-[20px] font-bold">{chosen ? `Order: ${chosen.name}` : "Place an order"}</h2>
        {!chosen ? <p className="mt-1 text-[13px] text-pw-muted">Select a package above to continue.</p> : (
          <p className="mt-1 text-[13px] text-pw-muted">${chosen.priceUsd.toLocaleString()} · estimated delivery ~{chosen.deliveryDays} days after payment and complete requirements.</p>
        )}
        <fieldset disabled={!chosen || busy} className="mt-4 grid gap-3 disabled:opacity-60 sm:grid-cols-2">
          <label className="text-[12px] text-pw-muted">Your name<input className={cx(input, "mt-1")} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" required /></label>
          <label className="text-[12px] text-pw-muted">Email<input type="email" className={cx(input, "mt-1")} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
          <label className="text-[12px] text-pw-muted sm:col-span-2">
            Requirements <span className="text-[11px]">({req.trim().length}/20 characters minimum)</span>
            <textarea rows={6} className={cx(input, "mt-1")} value={req} onChange={(e) => setReq(e.target.value)} maxLength={8000} placeholder="What do you need? Audience, goals, brand colours, examples you like, deadlines, anything we must avoid…" required />
          </label>
          <div className="sm:col-span-2">
            <div className="text-[12px] text-pw-muted">Reference files (optional · up to 3 · max 1 MB each)</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <label className={cx(btn.base, btn.ghost, "cursor-pointer", refs.length >= MAX_FILES && "pointer-events-none opacity-50")}>
                Add files
                <input type="file" multiple className="sr-only" accept="image/*,.pdf,.txt,.md,.csv,.doc,.docx" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              </label>
              {refs.map((r, i) => (
                <span key={i} className="flex items-center gap-1.5 rounded-lg border border-pw-line bg-pw-panel2 px-2 py-1 text-[12px]">
                  {r.name} <span className="text-pw-muted">{Math.max(1, Math.round(r.size / 1024))} KB</span>
                  <button type="button" aria-label={`Remove ${r.name}`} className="text-pw-muted hover:text-pw-red" onClick={() => setRefs(refs.filter((_, j) => j !== i))}>×</button>
                </span>
              ))}
            </div>
          </div>
          <label className="flex items-start gap-2 rounded-lg border border-pw-cyan/30 bg-pw-cyan/5 px-3 py-2.5 text-[12.5px] sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
            <span>I understand and agree that PixelSpun produces this work with AI assistance and that a person reviews it before delivery. <span className="text-pw-muted">(Required)</span></span>
          </label>
        </fieldset>
        {error && <div role="alert" className="mt-3 text-[13px] text-pw-red">{error}</div>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!valid || busy} className={cx(btn.base, btn.primary, "px-5 py-2 text-[14px]")}>
            {busy ? "Placing order…" : paymentsEnabled ? "Continue to secure payment" : "Request quote"}
          </button>
          <span className="text-[11.5px] text-pw-muted">{paymentsEnabled ? "You'll be redirected to Stripe. Production starts once payment is confirmed." : "No payment is taken now. You'll get a private portal link to track your order."}</span>
        </div>
      </form>
    </div>
  );
}
