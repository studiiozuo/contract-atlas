"use client";

import Link from "next/link";
import { Ban, CheckCheck, CircleAlert, CircleDot, Clock, Play, Square, TriangleAlert } from "lucide-react";
import { resolveStuckEmail, startSender, stopSender, unapproveEmail } from "@/app/actions";
import { Panel } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/lib/status";
import { useAction } from "./email-card";

export type SenderView = {
  running: boolean;
  problems: string[];
  sentToday: number;
  cap: number;
  nextSendAt: string | null;
  lastInboxCheckAt: string | null;
  lastError: string | null;
  sendHours: string;
  /** Set when the send window is closed now. */
  windowOpensAt: string | null;
  unsubscribeMode: string;
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—");

export function SenderPanel({ s }: { s: SenderView }) {
  const { pending, run } = useAction();
  const pct = Math.min(100, (s.sentToday / Math.max(1, s.cap)) * 100);
  return (
    <Panel
      title="Sender"
      description="Sends approved emails one at a time within the daily cap, with random gaps, and reads replies, bounces and unsubscribes."
      actions={
        s.running ? (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(stopSender)}><Square aria-hidden /> Stop</Button>
        ) : (
          <Button size="sm" disabled={pending || s.problems.length > 0} onClick={() => run(startSender)}><Play aria-hidden /> Start sending</Button>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <div className="text-xs text-muted-foreground">Status</div>
          <div className="mt-1">
            <StatusPill look={s.running
              ? { label: "Running", icon: CheckCheck, className: "border-good/40 bg-good/10 text-foreground" }
              : { label: "Stopped", icon: CircleDot, className: "border-border bg-muted text-muted-foreground" }} />
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Sent today</div>
          <div className="tabular mt-1 text-sm font-semibold">{s.sentToday} <span className="font-normal text-muted-foreground">of {s.cap}</span></div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="meter" aria-label="Sent today" aria-valuemin={0} aria-valuemax={s.cap} aria-valuenow={s.sentToday}>
            <div className="h-full rounded-full bg-signal" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Next send not before</div>
          <div className="mt-1 text-sm">{fmt(s.nextSendAt)}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Inbox last checked</div>
          <div className="mt-1 text-sm">{fmt(s.lastInboxCheckAt)}</div>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Send hours: {s.sendHours}
        {s.windowOpensAt ? <> · <span className="font-medium text-foreground">closed now, opens {fmt(s.windowOpensAt)}</span></> : s.sendHours !== "Any time" ? " · open now" : ""}
        {" "}(<Link href="/settings" className="underline">change</Link>)
      </p>
      <p className="mt-1 text-xs text-muted-foreground">Unsubscribe links: {s.unsubscribeMode}</p>
      {s.lastError && <p className="mt-2 text-xs text-critical">Last error: {s.lastError}</p>}
      {s.problems.length > 0 && (
        <div className="mt-3 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm">
          <p className="flex items-center gap-1.5 font-medium"><CircleAlert aria-hidden className="size-4" /> Not ready to send</p>
          <ul className="mt-1 list-disc pl-5 text-xs">{s.problems.map((p) => <li key={p}>{p}</li>)}</ul>
          <p className="mt-1 text-xs text-muted-foreground">Fix these in <Link href="/settings" className="underline">Settings</Link> or <code className="font-mono">.env</code>. Check with <code className="font-mono">pnpm sender status</code>.</p>
        </div>
      )}
    </Panel>
  );
}

export type QueueRow = {
  id: string; companyId: string; companyName: string; type: string; subject: string; to: string | null;
  state: "ready" | "waiting" | "blocked" | "stuck"; reason: string | null; dueAt: string | null;
};

const STATE = {
  ready: { label: "Ready", icon: CheckCheck, className: "border-signal/40 bg-signal-soft text-foreground" },
  waiting: { label: "Waiting", icon: Clock, className: "border-border bg-muted text-muted-foreground" },
  blocked: { label: "Won't send", icon: Ban, className: "border-critical/40 bg-critical/10 text-foreground" },
  stuck: { label: "Check needed", icon: TriangleAlert, className: "border-serious/50 bg-serious/10 text-foreground" },
};
const TYPE: Record<string, string> = { initial: "First email", followup1: "Follow-up 1", followup2: "Follow-up 2" };

export function QueueTable({ rows }: { rows: QueueRow[] }) {
  const { pending, run } = useAction();
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">Nothing approved yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="px-3 py-2 font-medium">State</th>
            <th className="px-3 py-2 font-medium">Lead</th>
            <th className="px-3 py-2 font-medium">Email</th>
            <th className="hidden px-3 py-2 font-medium lg:table-cell">To</th>
            <th className="px-3 py-2 font-medium">When / why</th>
            <th className="px-3 py-2"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b align-top last:border-0">
              <td className="px-3 py-2"><StatusPill look={STATE[r.state]} /></td>
              <td className="px-3 py-2"><Link href={`/leads/${r.companyId}`} className="font-medium hover:underline">{r.companyName}</Link></td>
              <td className="max-w-64 px-3 py-2"><div>{TYPE[r.type]}</div><div className="truncate text-xs text-muted-foreground">{r.subject}</div></td>
              <td className="hidden px-3 py-2 text-xs lg:table-cell">{r.to ?? "—"}</td>
              <td className="max-w-72 px-3 py-2 text-xs text-muted-foreground">
                {r.state === "ready" ? "Next free slot" : r.reason}
                {r.dueAt && r.state === "waiting" && <div>{fmt(r.dueAt)}</div>}
              </td>
              <td className="px-3 py-2 text-right whitespace-nowrap">
                {r.state === "stuck" ? (
                  <span className="inline-flex gap-1">
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => resolveStuckEmail(r.id, "sent"))}>It was sent</Button>
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => resolveStuckEmail(r.id, "retry"))}>Retry</Button>
                  </span>
                ) : (
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => unapproveEmail(r.id))}>Back to draft</Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
