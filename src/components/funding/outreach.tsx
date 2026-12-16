"use client";
// Outreach drafts and conversation history for one lead (used in the lead drawer and deal drawer).
import { useState } from "react";
import { Copy, Mail, Send } from "lucide-react";
import { B, call, cn, inputCls, Pill, Section, agoText, type Comm, type S } from "./kit";

const STATUS_TONE: Record<string, "n" | "a" | "p" | "w" | "r"> = { draft: "w", approved: "a", sending: "a", sent: "p", failed: "r", received: "p", cancelled: "n" };

function DraftEditor({ c, gmail, onDone, notify }: { c: Comm; gmail: boolean; onDone: () => void; notify: (m: string, err?: boolean) => void }) {
  const [subject, setSubject] = useState(c.subject ?? "");
  const [body, setBody] = useState(c.body);
  const [to, setTo] = useState(c.to ?? "");
  const [busy, setBusy] = useState(false);
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const editable = c.status === "draft" || c.status === "failed";
  const act = async (action: string) => {
    setBusy(true);
    try {
      const r = await call<{ comm: Comm }>(`/api/funding/comms/${c.id}`, action === "approve" || action === "save" ? { action, subject: c.channel === "email" ? subject : undefined, body, to } : { action });
      notify(action === "approve" ? (r.comm.status === "sent" ? `Sent to ${r.comm.to}` : "Approved — send it, then mark as sent") : action === "markSent" ? "Marked as sent" : action === "cancel" ? "Draft cancelled" : "Saved");
      onDone();
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  };
  const copy = () => navigator.clipboard.writeText(c.channel === "email" ? `Subject: ${subject}\n\n${body}` : body).then(() => notify("Copied"));
  const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <div className="mb-3 rounded-md border border-line bg-bg/40 p-2.5">
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px]">
        <Pill tone={STATUS_TONE[c.status]}>{c.status}</Pill>
        <Pill>{c.channel === "email" ? "Email" : c.channel === "linkedin" ? "LinkedIn" : c.channel}</Pill>
        <Pill>{c.kind.replace(/_/g, " ")}</Pill>
        {c.channel === "email" && <span className={cn("ml-auto num", words >= 150 ? "text-neg" : "text-muted")}>{words}/150 words</span>}
      </div>
      {c.classificationReason && c.kind === "initial_outreach" && <p className="mb-2 text-[12px] text-muted">Why them: {c.classificationReason}</p>}
      {c.channel === "email" && (
        <>
          <input disabled={!editable} value={to} onChange={(e) => setTo(e.target.value)} placeholder="Recipient email" className={cn(inputCls, "mb-1.5")} aria-label="To" />
          <input disabled={!editable} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className={cn(inputCls, "mb-1.5")} aria-label="Subject" />
        </>
      )}
      {c.channel === "linkedin" && c.to && <div className="mb-1.5 truncate text-[12px] text-muted">Profile: {c.to}</div>}
      <textarea disabled={!editable} value={body} onChange={(e) => setBody(e.target.value)} rows={c.channel === "email" ? 9 : 4} className={inputCls} aria-label="Message" />
      {c.complianceFlags.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-[12px] text-warn">
          {c.complianceFlags.map((f) => (
            <li key={f}>⚠ {f}</li>
          ))}
        </ul>
      )}
      {c.error && <div className="mt-1.5 text-[12px] text-neg">Send failed: {c.error}</div>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {editable && (
          <>
            <B kind="p" disabled={busy} onClick={() => act("approve")} title={gmail && c.channel === "email" ? "Your approval sends this email through Gmail" : "Approve; you send it yourself"}>
              <Send size={14} /> {gmail && c.channel === "email" && to ? "Approve & send" : "Approve"}
            </B>
            <B disabled={busy} onClick={() => act("save")}>Save</B>
            <B kind="g" disabled={busy} onClick={() => act("cancel")}>Discard</B>
          </>
        )}
        {c.status === "approved" && (
          <>
            {c.channel === "email" && to && (
              <a href={mailto} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-panel-2 px-3 text-[13px]">
                <Mail size={14} /> Open in mail
              </a>
            )}
            <B kind="p" disabled={busy} onClick={() => act("markSent")}>Mark as sent</B>
          </>
        )}
        <B kind="g" onClick={copy}>
          <Copy size={14} /> Copy
        </B>
      </div>
    </div>
  );
}

export function OutreachPanel({ leadId, s, refresh, notify }: { leadId: string; s: S; refresh: () => void; notify: (m: string, err?: boolean) => void }) {
  const comms = s.comms.filter((c) => c.leadId === leadId);
  const drafts = comms.filter((c) => c.direction === "outbound" && ["draft", "approved", "failed"].includes(c.status));
  const history = comms.filter((c) => !drafts.includes(c) && c.status !== "cancelled");
  const [log, setLog] = useState({ open: false, from: "", body: "", channel: "email" as "email" | "linkedin" | "other" });
  const submitLog = async () => {
    try {
      await call("/api/funding/comms", { leadId, from: log.from || undefined, body: log.body, channel: log.channel });
      notify("Reply logged — Follow-Up agent is classifying it");
      setLog({ open: false, from: "", body: "", channel: "email" });
      refresh();
    } catch (e) {
      notify((e as Error).message, true);
    }
  };
  return (
    <>
      <Section title={`Outreach drafts (${drafts.length})`}>
        {drafts.length ? drafts.map((c) => <DraftEditor key={`${c.id}:${c.updatedAt}`} c={c} gmail={s.metrics.gmail} onDone={refresh} notify={notify} />) : <p className="text-[13px] text-muted">No drafts. Use “Draft outreach”.</p>}
      </Section>
      <Section title={`Conversation (${history.length})`} right={<B kind="g" onClick={() => setLog({ ...log, open: !log.open })}>Log a reply</B>}>
        {log.open && (
          <div className="mb-3 space-y-1.5 rounded-md border border-line p-2.5">
            <div className="flex gap-1.5">
              <input value={log.from} onChange={(e) => setLog({ ...log, from: e.target.value })} placeholder="From (email or name)" className={inputCls} />
              <select value={log.channel} onChange={(e) => setLog({ ...log, channel: e.target.value as typeof log.channel })} className={cn(inputCls, "w-32")}>
                <option value="email">Email</option>
                <option value="linkedin">LinkedIn</option>
                <option value="other">Other</option>
              </select>
            </div>
            <textarea value={log.body} onChange={(e) => setLog({ ...log, body: e.target.value })} rows={4} placeholder="Paste their reply" className={inputCls} />
            <B kind="p" disabled={!log.body.trim()} onClick={submitLog}>Save reply</B>
          </div>
        )}
        {history.length === 0 && !log.open && <p className="text-[13px] text-muted">No messages yet.</p>}
        <ol className="space-y-2">
          {history.map((c) => (
            <li key={c.id} className={cn("rounded-md border p-2.5 text-[13px]", c.direction === "inbound" ? "border-pos/30 bg-pos/5" : "border-line")}>
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                <span className="font-medium text-fg">{c.direction === "inbound" ? (c.from ?? "Investor") : "You"}</span>
                <Pill tone={STATUS_TONE[c.status]}>{c.status}</Pill>
                {c.classification && <Pill tone={["not_interested", "opt_out"].includes(c.classification) ? "r" : "p"}>{c.classification.replace(/_/g, " ")}</Pill>}
                <span className="ml-auto">{agoText(c.receivedAt ?? c.sentAt ?? c.createdAt)}</span>
              </div>
              {c.subject && <div className="font-medium">{c.subject}</div>}
              <p className="whitespace-pre-wrap text-[13px] leading-snug text-fg/90">{c.body.length > 1200 ? `${c.body.slice(0, 1200)}…` : c.body}</p>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}
