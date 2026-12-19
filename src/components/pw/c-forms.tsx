"use client";
// Client islands for operations / finance / admin pages (worker C).
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAct } from "./act";
import { btn, cx, input } from "./ui";

function Err({ e }: { e: string | null }) {
  return e ? <div className="mt-1 text-[11.5px] text-pw-red">{e}</div> : null;
}
function Ok({ msg }: { msg: string | null }) {
  return msg ? <div className="mt-1 text-[11.5px] text-pw-emerald">{msg}</div> : null;
}
const label = "mb-1 block text-[11px] font-medium uppercase tracking-wider text-pw-muted";

/** Approve / reject / request changes with a note. */
export function DecisionForm({ id, action = "decide_approval", allowChanges = true }: { id: string; action?: string; allowChanges?: boolean }) {
  const { run, busy, error } = useAct();
  const [note, setNote] = useState("");
  const decide = (decision: string) => run(action, { id, decision, note: note || undefined });
  return (
    <div className="mt-3">
      <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Decision note (optional, recorded in the audit log)" rows={2} className={input} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => decide("approved")} className={cx(btn.base, btn.success)}>Approve</button>
        {allowChanges && <button disabled={busy} onClick={() => decide("changes_requested")} className={cx(btn.base, btn.ghost)}>Request changes</button>}
        <button disabled={busy} onClick={() => decide("rejected")} className={cx(btn.base, btn.danger)}>Reject</button>
      </div>
      <Err e={error} />
    </div>
  );
}

/** Manual payment reconciliation — a reference is mandatory. */
export function PaymentForm({ projectId, contractId, orderId, marketplace = "direct", defaultAmount }: { projectId?: string; contractId?: string; orderId?: string; marketplace?: string; defaultAmount?: number }) {
  const { run, busy, error } = useAct();
  const [f, setF] = useState({ marketplace, grossUsd: defaultAmount ? String(defaultAmount) : "", reference: "", marketplaceFeeUsd: "", processingFeeUsd: "", payoutConfirmed: false });
  const [ok, setOk] = useState<string | null>(null);
  return (
    <form
      className="grid gap-2 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setOk(null);
        const r = await run("record_payment", {
          projectId, contractId, orderId, marketplace: f.marketplace, grossUsd: Number(f.grossUsd), reference: f.reference, payoutConfirmed: f.payoutConfirmed,
          ...(f.marketplaceFeeUsd && { marketplaceFeeUsd: Number(f.marketplaceFeeUsd) }), ...(f.processingFeeUsd && { processingFeeUsd: Number(f.processingFeeUsd) }),
        });
        if (r) { setOk("Payment recorded and reconciled."); setF({ ...f, reference: "" }); }
      }}
    >
      <div><label className={label}>Marketplace</label>
        <select aria-label="Marketplace" value={f.marketplace} onChange={(e) => setF({ ...f, marketplace: e.target.value })} className={input}>
          {["fiverr", "upwork", "pixelspun", "direct"].map((m) => <option key={m}>{m}</option>)}
        </select></div>
      <label className="block"><span className={label}>Gross amount (USD)</span><input required type="number" min="0.01" step="0.01" value={f.grossUsd} onChange={(e) => setF({ ...f, grossUsd: e.target.value })} className={input} /></label>
      <label className="block sm:col-span-2"><span className={label}>Payment reference (required — Stripe/marketplace transaction id)</span><input required minLength={3} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="e.g. pi_3Q… or Upwork txn #" className={input} /></label>
      <label className="block"><span className={label}>Marketplace fee (blank = default %)</span><input type="number" min="0" step="0.01" value={f.marketplaceFeeUsd} onChange={(e) => setF({ ...f, marketplaceFeeUsd: e.target.value })} className={input} /></label>
      <label className="block"><span className={label}>Processing fee (blank = default)</span><input type="number" min="0" step="0.01" value={f.processingFeeUsd} onChange={(e) => setF({ ...f, processingFeeUsd: e.target.value })} className={input} /></label>
      <label className="flex items-center gap-2 text-[12.5px] sm:col-span-2"><input type="checkbox" checked={f.payoutConfirmed} onChange={(e) => setF({ ...f, payoutConfirmed: e.target.checked })} /> Payout received in bank (counts toward available cash)</label>
      <div className="sm:col-span-2"><button disabled={busy} className={cx(btn.base, btn.success)}>Record verified payment</button><Err e={error} /><Ok msg={ok} /></div>
    </form>
  );
}

export function RefundForm({ payments }: { payments: { id: string; label: string }[] }) {
  const { run, busy, error } = useAct();
  const [f, setF] = useState({ paymentId: payments[0]?.id ?? "", amountUsd: "", reason: "" });
  const [ok, setOk] = useState<string | null>(null);
  if (!payments.length) return <div className="text-[12px] text-pw-muted">No confirmed payments to refund.</div>;
  return (
    <form className="grid gap-2" onSubmit={async (e) => { e.preventDefault(); setOk(null); if (await run("record_refund", { ...f, amountUsd: Number(f.amountUsd) })) setOk("Refund recorded."); }}>
      <label className="block"><span className={label}>Payment</span><select value={f.paymentId} onChange={(e) => setF({ ...f, paymentId: e.target.value })} className={input}>{payments.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      <label className="block"><span className={label}>Amount (USD)</span><input required type="number" min="0.01" step="0.01" value={f.amountUsd} onChange={(e) => setF({ ...f, amountUsd: e.target.value })} className={input} /></label>
      <label className="block"><span className={label}>Reason</span><input required minLength={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={input} /></label>
      <div><button disabled={busy} className={cx(btn.base, btn.danger)}>Record refund</button><Err e={error} /><Ok msg={ok} /></div>
    </form>
  );
}

export function ExpenseForm() {
  const { run, busy, error } = useAct();
  const [f, setF] = useState({ category: "hosting", amountUsd: "", description: "" });
  const [ok, setOk] = useState<string | null>(null);
  return (
    <form className="grid gap-2" onSubmit={async (e) => { e.preventDefault(); setOk(null); if (await run("record_expense", { ...f, amountUsd: Number(f.amountUsd) })) { setOk("Expense recorded."); setF({ ...f, amountUsd: "", description: "" }); } }}>
      <label className="block"><span className={label}>Category</span><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={input}>{["api", "hosting", "software", "human_labor", "marketplace_connects", "other"].map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="block"><span className={label}>Amount (USD)</span><input required type="number" min="0.01" step="0.01" value={f.amountUsd} onChange={(e) => setF({ ...f, amountUsd: e.target.value })} className={input} /></label>
      <label className="block"><span className={label}>Description</span><input required minLength={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={input} /></label>
      <div><button disabled={busy} className={cx(btn.base, btn.primary)}>Record expense</button><Err e={error} /><Ok msg={ok} /></div>
    </form>
  );
}

export function ReviewForm({ projectId }: { projectId: string }) {
  const { run, busy, error } = useAct();
  const [f, setF] = useState({ rating: "5", evidenceUrl: "" });
  const [ok, setOk] = useState<string | null>(null);
  return (
    <form className="grid gap-2 sm:grid-cols-[100px_1fr_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); setOk(null); if ((await run("record_review", { projectId, rating: Number(f.rating), evidenceUrl: f.evidenceUrl })) !== undefined) setOk("Verified review recorded."); }}>
      <label className="block"><span className={label}>Rating</span><select value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value })} className={input}>{[5, 4, 3, 2, 1].map((r) => <option key={r}>{r}</option>)}</select></label>
      <label className="block"><span className={label}>Evidence link (published review)</span><input required type="url" value={f.evidenceUrl} onChange={(e) => setF({ ...f, evidenceUrl: e.target.value })} placeholder="https://…" className={input} /></label>
      <button disabled={busy} className={cx(btn.base, btn.primary)}>Record</button>
      <div className="sm:col-span-3"><Err e={error} /><Ok msg={ok} /></div>
    </form>
  );
}

/** URL-param filter selects. */
export function ParamSelect({ name, options, value, label: lab }: { name: string; options: [string, string][]; value: string; label: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  return (
    <label className="flex items-center gap-1.5 text-[12px] text-pw-muted">
      {lab}
      <select
        aria-label={lab || name}
        value={value}
        onChange={(e) => {
          const u = new URLSearchParams(sp.toString());
          if (e.target.value) u.set(name, e.target.value);
          else u.delete(name);
          router.push(`?${u.toString()}`);
        }}
        className={cx(input, "w-auto py-1")}
      >
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

/** Download rows as CSV (client-side). */
export function CsvButton({ rows, filename }: { rows: (string | number)[][]; filename: string }) {
  return (
    <button
      className={cx(btn.base, btn.ghost, "px-2 py-1 text-[11.5px]")}
      onClick={() => {
        const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        a.download = filename;
        a.click();
        URL.revokeObjectURL(a.href);
      }}
    >
      Export CSV
    </button>
  );
}

export function SecretForm({ integrations }: { integrations: string[] }) {
  const { run, busy, error } = useAct();
  const [f, setF] = useState({ integration: integrations[0], secret: "" });
  const [ok, setOk] = useState<string | null>(null);
  return (
    <form className="grid gap-2 sm:grid-cols-[160px_1fr_auto] sm:items-end" onSubmit={async (e) => { e.preventDefault(); setOk(null); const r = await run<{ note: string }>("save_secret", f); if (r) { setOk(r.note); setF({ ...f, secret: "" }); } }}>
      <label className="block"><span className={label}>Integration</span><select value={f.integration} onChange={(e) => setF({ ...f, integration: e.target.value })} className={input}>{integrations.map((i) => <option key={i}>{i}</option>)}</select></label>
      <label className="block"><span className={label}>Secret (write-only, stored AES-256-GCM)</span><input required type="password" autoComplete="off" minLength={8} value={f.secret} onChange={(e) => setF({ ...f, secret: e.target.value })} className={input} /></label>
      <button disabled={busy} className={cx(btn.base, btn.primary)}>Store encrypted</button>
      <div className="sm:col-span-3"><Err e={error} /><Ok msg={ok} /></div>
    </form>
  );
}

/** Generic settings number/text field saving via save_settings. */
export function SettingsNumbers({ fields }: { fields: { key: string; label: string; value: number; min: number; max: number; step?: number; hint?: string }[] }) {
  const { run, busy, error } = useAct();
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(fields.map((f) => [f.key, String(f.value)])));
  const [ok, setOk] = useState<string | null>(null);
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); setOk(null); if (await run("save_settings", Object.fromEntries(fields.map((f) => [f.key, Number(v[f.key])])))) setOk("Saved."); }}>
      {fields.map((f) => (
        <div key={f.key}>
          <label className={label} htmlFor={`lim-${f.key}`}>{f.label}</label>
          <input id={`lim-${f.key}`} type="number" min={f.min} max={f.max} step={f.step ?? 1} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} className={input} />
          {f.hint && <div className="mt-0.5 text-[11px] text-pw-muted">{f.hint}</div>}
        </div>
      ))}
      <div className="sm:col-span-2"><button disabled={busy} className={cx(btn.base, btn.primary)}>Save limits</button><Err e={error} /><Ok msg={ok} /></div>
    </form>
  );
}

export function FeesForm({ fees }: { fees: { fiverrPct: number; upworkPct: number; upworkConnectUsd: number; stripePct: number; stripeFixedUsd: number } }) {
  const { run, busy, error } = useAct();
  const [v, setV] = useState({ fiverrPct: +(fees.fiverrPct * 100).toFixed(4), upworkPct: +(fees.upworkPct * 100).toFixed(4), upworkConnectUsd: fees.upworkConnectUsd, stripePct: +(fees.stripePct * 100).toFixed(4), stripeFixedUsd: fees.stripeFixedUsd });
  const [ok, setOk] = useState<string | null>(null);
  const F = (k: keyof typeof v, l: string, step = 0.1) => (
    <label className="block"><span className={label}>{l}</span><input type="number" min={0} step={step} value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} className={input} /></label>
  );
  return (
    <form className="grid gap-3 sm:grid-cols-3" onSubmit={async (e) => { e.preventDefault(); setOk(null); if (await run("save_settings", { fees: { fiverrPct: v.fiverrPct / 100, upworkPct: v.upworkPct / 100, upworkConnectUsd: v.upworkConnectUsd, stripePct: v.stripePct / 100, stripeFixedUsd: v.stripeFixedUsd } })) setOk("Fee assumptions saved."); }}>
      {F("fiverrPct", "Fiverr fee %")}{F("upworkPct", "Upwork fee %")}{F("upworkConnectUsd", "Upwork Connect $", 0.01)}{F("stripePct", "Stripe %")}{F("stripeFixedUsd", "Stripe fixed $", 0.01)}
      <div className="sm:col-span-3"><button disabled={busy} className={cx(btn.base, btn.primary)}>Save fees</button><Err e={error} /><Ok msg={ok} /></div>
    </form>
  );
}

export function PortfolioEditor({ portfolio, qualifications }: { portfolio: { title: string; url: string; description: string }[]; qualifications: string[] }) {
  const { run, busy, error } = useAct();
  const [items, setItems] = useState(portfolio);
  const [quals, setQuals] = useState(qualifications.join("\n"));
  const [ok, setOk] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <div>
        <label className={label} htmlFor="pw-quals">Verified qualifications (one per line — proposals use only these)</label>
        <textarea id="pw-quals" rows={4} value={quals} onChange={(e) => setQuals(e.target.value)} className={input} />
      </div>
      <div>
        <div className={label}>Real portfolio items</div>
        {items.map((it, i) => (
          <div key={i} className="mb-2 grid gap-1.5 sm:grid-cols-[1fr_1fr_2fr_auto]">
            <input value={it.title} placeholder="Title" onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} className={input} />
            <input value={it.url} placeholder="https://…" onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} className={input} />
            <input value={it.description} placeholder="What it shows" onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} className={input} />
            <button type="button" onClick={() => setItems(items.filter((_, j) => j !== i))} className={cx(btn.base, btn.ghost)}>Remove</button>
          </div>
        ))}
        <button type="button" onClick={() => setItems([...items, { title: "", url: "", description: "" }])} className={cx(btn.base, btn.ghost)}>+ Add portfolio item</button>
      </div>
      <button disabled={busy} onClick={async () => { setOk(null); if (await run("save_settings", { portfolio: items.filter((x) => x.title && x.url), qualifications: quals.split("\n").map((q) => q.trim()).filter((q) => q.length >= 2) })) setOk("Saved."); }} className={cx(btn.base, btn.primary)}>Save credentials & portfolio</button>
      <Err e={error} /><Ok msg={ok} />
    </div>
  );
}

export function ScopesEditor({ scopes }: { scopes: string[] }) {
  const { run, busy, error } = useAct();
  const [v, setV] = useState(scopes.join("\n"));
  const [ok, setOk] = useState<string | null>(null);
  return (
    <div>
      <textarea rows={3} value={v} onChange={(e) => setV(e.target.value)} placeholder="pixelspun:send_client_message" className={cx(input, "font-mono")} />
      <button disabled={busy} onClick={async () => { setOk(null); if (await run("save_settings", { automationScopes: v.split("\n").map((s) => s.trim()).filter(Boolean) })) setOk("Scopes saved."); }} className={cx(btn.base, btn.primary, "mt-2")}>Save scopes</button>
      <Err e={error} /><Ok msg={ok} />
    </div>
  );
}

interface Check { key: string; label: string; ok: boolean; detail: string }
/** ENABLE LIVE WORKFORCE verification panel. */
export function LivePanel({ liveEnabled, env, pendingLiveApprovalId }: { liveEnabled: boolean; env: string; pendingLiveApprovalId?: string }) {
  const { run, busy, error } = useAct();
  const [r, setR] = useState<{ ready: boolean; checks: Check[] } | null>(null);
  const verify = async () => { const x = await run<{ ready: boolean; checks: Check[] }>("live_readiness"); if (x) setR(x); };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={verify} className={cx(btn.base, btn.ghost)}>Verify readiness</button>
        {!liveEnabled && <button disabled={busy} onClick={async () => { await run("request_live"); verify(); }} className={cx(btn.base, btn.ghost)}>Request operator approval</button>}
        {!liveEnabled && pendingLiveApprovalId && <button disabled={busy} onClick={async () => { await run("decide_live", { id: pendingLiveApprovalId, decision: "approved", note: "Operator approved enabling live workforce" }); verify(); }} className={cx(btn.base, btn.success)}>Approve live request</button>}
      </div>
      {r && (
        <ul className="divide-y divide-pw-line rounded-lg border border-pw-line">
          {r.checks.map((c) => (
            <li key={c.key} className="flex items-start gap-2 px-3 py-2 text-[12.5px]">
              <span className={cx("font-bold", c.ok ? "text-pw-emerald" : "text-pw-red")}>{c.ok ? "✓" : "✗"}</span>
              <span className="w-44 shrink-0 font-medium">{c.label}</span>
              <span className="text-pw-muted">{c.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {!liveEnabled ? (
        <button disabled={busy || !r?.ready} onClick={() => run("enable_live")} className={cx(btn.base, "w-full bg-pw-emerald py-3 font-display text-[15px] uppercase tracking-[0.2em] text-black hover:brightness-110")} title={r?.ready ? "All checks pass" : "Run verification — every check must pass"}>
          Enable live workforce
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] text-pw-emerald">Live workforce is enabled. Current view: {env.toUpperCase()}</span>
          <button disabled={busy} onClick={() => run("switch_env", { env: env === "live" ? "demo" : "live" }).then(() => location.reload())} className={cx(btn.base, btn.primary)}>Switch to {env === "live" ? "demo" : "live"}</button>
          <button disabled={busy} onClick={() => confirm("Disable live workforce?") && run("disable_live").then(() => location.reload())} className={cx(btn.base, btn.danger)}>Disable live</button>
        </div>
      )}
      <Err e={error} />
    </div>
  );
}

