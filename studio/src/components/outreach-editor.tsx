"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { clsx } from "clsx";
import type { OutreachMessage } from "@/lib/types";
import { api, btn, inputCls, labelCls, Spinner } from "./client";

/** Edit → compliance re-check → approve → send (email via Resend) or mark sent (manual channels). */
export function OutreachEditor({ m, canSendEmail, locked }: { m: OutreachMessage; canSendEmail: boolean; locked?: string }) {
  const router = useRouter();
  const [subject, setSubject] = useState(m.subject ?? "");
  const [body, setBody] = useState(m.body);
  const [to, setTo] = useState(m.to ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const dirty = subject !== (m.subject ?? "") || body !== m.body || to !== (m.to ?? "");
  const run = async (op: string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(op);
    setErr(null);
    try {
      await api(`/api/outreach/${m.id}`, "POST", { op, subject: m.channel === "email" ? subject : undefined, body, to: to || undefined });
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  const editable = m.status === "draft" || m.status === "approved" || m.status === "blocked";
  const B = ({ op, label, tone = "secondary", confirm, disabled }: { op: string; label: string; tone?: keyof typeof btn; confirm?: string; disabled?: boolean }) => (
    <button type="button" disabled={!!busy || disabled} onClick={() => run(op, confirm)} className={clsx(btn.base, btn[tone])}>
      {busy === op && <Spinner />}
      {label}
    </button>
  );
  return (
    <div className="space-y-2">
      {m.channel === "email" && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label><span className={labelCls}>To (published address only)</span><input value={to} onChange={(e) => setTo(e.target.value)} disabled={!editable} className={inputCls} /></label>
          <label><span className={labelCls}>Subject</span><input value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!editable} className={inputCls} /></label>
        </div>
      )}
      <label className="block"><span className={labelCls}>Message</span><textarea value={body} onChange={(e) => setBody(e.target.value)} disabled={!editable} rows={9} className={`${inputCls} font-[inherit] leading-relaxed`} /></label>
      <ul className="grid grid-cols-1 gap-1 text-[12px] sm:grid-cols-2">
        {m.checks.map((c) => (
          <li key={c.rule} className={clsx("flex gap-1.5", c.ok ? "text-emerald-700" : "text-red-700")}>
            <span aria-hidden>{c.ok ? "✓" : "✕"}</span>
            <span><b>{c.rule}</b>{c.note ? ` — ${c.note}` : ""}</span>
          </li>
        ))}
      </ul>
      {locked ? (
        <p className="text-[12px] text-red-700">{locked}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {editable && <B op="save" label={dirty ? "Save & re-check" : "Re-check"} />}
          {(m.status === "draft" || m.status === "blocked") && <B op="approve" label="Approve" tone="green" disabled={dirty} />}
          {m.status === "approved" && m.channel === "email" && canSendEmail && <B op="send" label="Send email now" tone="blue" confirm={`Send this email to ${to}? This cannot be undone.`} />}
          {m.status === "approved" && <B op="mark_sent" label="Mark as sent manually" confirm="Confirm you sent this message yourself (follow-ups will be scheduled)." />}
          {(m.status === "draft" || m.status === "approved" || m.status === "blocked") && <B op="reject" label="Reject" tone="danger" />}
          <button type="button" className={clsx(btn.base, btn.secondary)} onClick={async () => { await navigator.clipboard.writeText(m.channel === "email" ? `Subject: ${subject}\n\n${body}` : body); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</button>
        </div>
      )}
      {dirty && (m.status === "draft" || m.status === "blocked") && <p className="text-[11.5px] text-amber-700">Save your edits so compliance checks re-run before approval.</p>}
      {err && <p className="text-[12.5px] text-red-600">{err}</p>}
    </div>
  );
}
