"use client";
// Shared operator tools for the marketplace pages: agent draft generator and contract/order intake.
import { useState } from "react";
import { useAct } from "./act";
import { SimTag, Tag, btn, cx, input } from "./ui";

export interface DraftPreset { key: string; label: string; purpose: string; placeholder: string }

/** Generates DRAFT text with an agent. Nothing is sent anywhere — the operator copies and posts it manually. */
export function DraftTool({ agentId, agentLabel, agentActive, presets, fallbackNote }: { agentId: string; agentLabel: string; agentActive: boolean; presets: DraftPreset[]; fallbackNote?: string }) {
  const { run, busy, error } = useAct();
  const [preset, setPreset] = useState(presets[0].key);
  const [prompt, setPrompt] = useState("");
  const [out, setOut] = useState<{ text: string; simulated: boolean; costUsd: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const p = presets.find((x) => x.key === preset)!;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-pw-muted">
        Drafting agent: <span className="font-semibold text-pw-fg">{agentLabel}</span>
        {agentActive ? <Tag tone="emerald">Active</Tag> : <Tag tone="amber">Not activated</Tag>}
      </div>
      {!agentActive && <div className="rounded-lg border border-pw-amber/40 bg-pw-amber/10 px-3 py-2 text-[12px] text-pw-amber">{fallbackNote ?? "This agent is not activated. Activate it in Agent Workforce (requires approval)."}</div>}
      <div className="flex flex-wrap gap-1.5">
        {presets.map((x) => (
          <button key={x.key} type="button" onClick={() => setPreset(x.key)} className={cx(btn.base, preset === x.key ? btn.primary : btn.ghost, "px-2 py-1 text-[11.5px]")}>{x.label}</button>
        ))}
      </div>
      <textarea rows={4} className={input} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={p.placeholder} />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || !agentActive || prompt.trim().length < 3}
          className={cx(btn.base, btn.primary)}
          onClick={async () => {
            const r = await run<{ text: string; simulated: boolean; costUsd: number }>("draft_text", { agentId, purpose: p.purpose, prompt });
            if (r) { setOut(r); setCopied(false); }
          }}
        >
          {busy ? "Drafting…" : `Generate ${p.label.toLowerCase()}`}
        </button>
        <span className="text-[11px] text-pw-muted">Drafts only — never posted or sent automatically.</span>
      </div>
      {error && <div className="text-[12px] text-pw-red">{error}</div>}
      {out && (
        <div className="rounded-lg border border-pw-line bg-pw-panel2/60">
          <div className="flex items-center justify-between gap-2 border-b border-pw-line px-3 py-1.5">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-pw-muted">Draft {out.simulated ? <SimTag /> : <span>· cost ${out.costUsd.toFixed(4)}</span>}</div>
            <button type="button" className="text-[12px] text-pw-cyan" onClick={() => { navigator.clipboard?.writeText(out.text); setCopied(true); }}>{copied ? "Copied" : "Copy"}</button>
          </div>
          <pre tabIndex={0} className="max-h-80 overflow-auto whitespace-pre-wrap px-3 py-2 font-pw text-[12.5px] leading-relaxed">{out.text}</pre>
        </div>
      )}
    </div>
  );
}

const CATS: [string, string][] = [
  ["website_development", "Website development"], ["graphic_design", "Graphic design"], ["ai_automation", "AI automation"], ["social_media", "Social media"], ["video_production", "Video production"],
  ["seo", "SEO"], ["data_entry", "Data entry"], ["research", "Research"], ["copywriting", "Copywriting"], ["ecommerce", "E-commerce"], ["business_intelligence", "Business intelligence"],
];

/** Record a confirmed order / contract offer. Acceptance always goes to the Approval Center. */
export function ContractIntake({ marketplace, proposalId, opportunityId, defaultTitle, defaultValue, defaultCategory, submitLabel }: { marketplace: "fiverr" | "upwork" | "direct" | "pixelspun"; proposalId?: string; opportunityId?: string; defaultTitle?: string; defaultValue?: number; defaultCategory?: string; submitLabel?: string }) {
  const { run, busy, error } = useAct();
  const [f, setF] = useState({ clientName: "", clientEmail: "", title: defaultTitle ?? "", valueUsd: defaultValue ? String(defaultValue) : "", dueAt: "", category: defaultCategory ?? "website_development", reqs: "", ai: false });
  const [done, setDone] = useState(false);
  const set = (k: string, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  return (
    <form
      className="grid gap-2 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await run("record_contract", {
          clientName: f.clientName, ...(f.clientEmail && { clientEmail: f.clientEmail }), marketplace, title: f.title, valueUsd: Number(f.valueUsd),
          ...(f.dueAt && { dueAt: new Date(f.dueAt).toISOString() }), ...(proposalId && { proposalId }), ...(opportunityId && { opportunityId }),
          aiAssistanceAuthorized: f.ai, requirements: f.reqs.split("\n").map((x) => x.trim()).filter(Boolean), category: f.category,
        });
        if (r) { setDone(true); setF((x) => ({ ...x, clientName: "", clientEmail: "", reqs: "" })); }
      }}
    >
      <input required className={input} placeholder="Client name" value={f.clientName} onChange={(e) => set("clientName", e.target.value)} />
      <input type="email" className={input} placeholder="Client email (optional)" value={f.clientEmail} onChange={(e) => set("clientEmail", e.target.value)} />
      <input required className={cx(input, "sm:col-span-2")} placeholder="Order / contract title" value={f.title} onChange={(e) => set("title", e.target.value)} />
      <input required type="number" min="0.01" step="any" className={input} placeholder="Value (USD)" value={f.valueUsd} onChange={(e) => set("valueUsd", e.target.value)} />
      <input type="date" aria-label="Due date" className={input} value={f.dueAt} onChange={(e) => set("dueAt", e.target.value)} title="Due date" />
      <select aria-label="Category" className={cx(input, "sm:col-span-2")} value={f.category} onChange={(e) => set("category", e.target.value)}>
        {CATS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <textarea required rows={3} className={cx(input, "sm:col-span-2")} placeholder="Client requirements — one per line (copied from the order)" value={f.reqs} onChange={(e) => set("reqs", e.target.value)} />
      <label className="flex items-start gap-2 text-[12px] sm:col-span-2">
        <input type="checkbox" className="mt-0.5" checked={f.ai} onChange={(e) => set("ai", e.target.checked)} />
        <span>The client has agreed to AI-assisted fulfillment with human review. <span className="text-pw-muted">If unchecked, production waits for a client-authorization approval.</span></span>
      </label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={busy} className={cx(btn.base, btn.primary)}>{busy ? "Recording…" : submitLabel ?? "Record & request acceptance approval"}</button>
        {done && <span className="text-[12px] text-pw-emerald">Recorded — acceptance is waiting in the Approval Center.</span>}
        {error && <span className="text-[12px] text-pw-red">{error}</span>}
      </div>
    </form>
  );
}

/** Client-side package pricing calculator: suggested price vs. estimated net after the marketplace fee. Not persisted. */
export function PackagePrice({ base, feePct, fixed = 0 }: { base: number; feePct: number; fixed?: number }) {
  const [price, setPrice] = useState(base);
  const net = Math.max(0, price - price * feePct - fixed);
  return (
    <div className="flex items-center gap-2 text-[12px]">
      <span className="text-pw-muted">$</span>
      <span className="w-20 shrink-0"><input type="number" min={5} step={5} value={price} onChange={(e) => setPrice(Number(e.target.value))} className={cx(input, "py-1")} aria-label="Package price" /></span>
      <span className="whitespace-nowrap text-pw-muted">→ est. net</span>
      <span className="font-semibold tabular-nums text-pw-emerald">${net.toFixed(2)}</span>
    </div>
  );
}
