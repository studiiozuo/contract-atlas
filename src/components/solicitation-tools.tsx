"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Btn, inputCls } from "@/components/ui";

export interface PickOption { id: string; label: string }

/** Choose a Live Feed contract, or paste any SAM.gov notice link or ID. */
export function NoticePicker({ options, current }: { options: PickOption[]; current?: string }) {
  const router = useRouter();
  const [paste, setPaste] = useState("");
  const [err, setErr] = useState("");
  const go = (id: string) => router.push(id ? `/how-to-bid?notice=${id}` : "/how-to-bid");
  const fromPaste = () => {
    const m = paste.trim().match(/([0-9a-f]{32})/i);
    if (!m) return setErr("Paste the notice's SAM.gov link (sam.gov/opp/…/view) or its 32-character notice ID.");
    setErr("");
    go(m[1].toLowerCase());
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <label className="grid gap-1 text-[13px]">
        <span className="text-muted">Pick an open contract from the Live Feed</span>
        <select className={`${inputCls} min-w-0`} value={current ?? ""} onChange={(e) => go(e.target.value)}>
          <option value="">Choose a contract…</option>
          {current && !options.some((o) => o.id === current) && <option value={current}>Notice {current.slice(0, 8)}…</option>}
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      <form className="grid gap-1 text-[13px]" onSubmit={(e) => { e.preventDefault(); fromPaste(); }}>
        <span className="text-muted">…or paste a SAM.gov link</span>
        <div className="flex min-w-0 gap-2">
          <input className={`${inputCls} min-w-0`} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="https://sam.gov/opp/…/view" aria-label="SAM.gov notice link or ID" />
          <Btn type="submit">Open</Btn>
        </div>
        {err && <span className="text-[12px] text-neg">{err}</span>}
      </form>
    </div>
  );
}

/** Runs a read (download + extract) or the AI step-writer, then refreshes the page. */
export function GuideAction({ notice, action, label, busyLabel, variant = "primary" }: { notice: string; action: "read" | "ai"; label: string; busyLabel: string; variant?: "primary" | "default" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/solicitation-guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notice, action }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex flex-col gap-1">
      <Btn variant={variant} onClick={run} disabled={busy}>{busy ? busyLabel : label}</Btn>
      {err && <span className="max-w-md text-[12px] text-neg">{err}</span>}
    </span>
  );
}
