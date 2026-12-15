"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import type { MessageStatus, MessageType } from "@sp/db";
import { draftProblems, MAX_INITIAL_WORDS, pitchWordCount } from "@sp/db/types";
import { approveEmails, rejectEmails, saveEmail, type ActionResult } from "@/app/actions";
import { WithPlaceholders } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MessageStatusBadge } from "@/lib/status";
import { cn } from "@/lib/utils";

const LABEL: Record<MessageType, string> = { initial: "First email", followup1: "Follow-up 1", followup2: "Follow-up 2" };

export type EmailCardData = {
  id: string;
  type: MessageType;
  status: MessageStatus;
  subject: string;
  body: string;
  error: string | null;
  preview: { subject: string; text: string; problems: string[] };
  when: string | null;
};

export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message);
      after?.();
      router.refresh();
    });
  return { pending, run };
}

export function EmailCard({ m }: { m: EmailCardData }) {
  const { pending, run } = useAction();
  const [mode, setMode] = useState<"raw" | "preview" | "edit">("raw");
  const [subject, setSubject] = useState(m.subject);
  const [body, setBody] = useState(m.body);
  const live = useMemo(() => draftProblems(m.type, subject, body), [m.type, subject, body]);
  const words = pitchWordCount(body);
  const blocking = mode === "edit" ? live.map((p) => p.message) : m.preview.problems;

  return (
    <li className="flex min-w-0 flex-col rounded-md border">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5">
        <span className="text-xs font-medium">{LABEL[m.type]}</span>
        <div className="flex items-center gap-1">
          {mode !== "edit" && (
            <Button size="xs" variant="ghost" aria-pressed={mode === "preview"} onClick={() => setMode(mode === "preview" ? "raw" : "preview")}>
              <Eye aria-hidden /> {mode === "preview" ? "Template" : "Preview"}
            </Button>
          )}
          <MessageStatusBadge status={m.status} />
        </div>
      </div>

      <div className="flex-1 px-3 py-2">
        {mode === "edit" ? (
          <div className="grid gap-2">
            <Input aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-8 font-medium" />
            <Textarea aria-label="Body" value={body} onChange={(e) => setBody(e.target.value)} rows={12} className="font-mono text-xs leading-relaxed" />
            <p className={cn("text-xs tabular", words > MAX_INITIAL_WORDS ? "text-critical" : "text-muted-foreground")}>
              Pitch: {words} / {MAX_INITIAL_WORDS} words (before the sign-off)
            </p>
          </div>
        ) : mode === "preview" ? (
          <>
            <div className="text-sm font-medium">{m.preview.subject}</div>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{m.preview.text}</p>
          </>
        ) : (
          <>
            <div className="text-sm font-medium"><WithPlaceholders text={m.subject} /></div>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap"><WithPlaceholders text={m.body} /></p>
          </>
        )}
        {blocking.length > 0 && (
          <ul className="mt-2 space-y-0.5 rounded border border-warning/50 bg-warning/10 px-2 py-1.5 text-xs" aria-label="Problems">
            {blocking.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
        {m.error && mode !== "edit" && <p className="mt-2 text-xs text-critical">{m.error}</p>}
        {m.when && <p className="mt-2 text-xs text-muted-foreground">{m.when}</p>}
      </div>

      {(m.status === "draft" || m.status === "rejected") && (
        <div className="flex flex-wrap items-center gap-1.5 border-t px-3 py-2">
          {mode === "edit" ? (
            <>
              <Button size="sm" disabled={pending || live.length > 0} onClick={() => run(() => saveEmail(m.id, subject, body), () => setMode("raw"))}>Save</Button>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => { setSubject(m.subject); setBody(m.body); setMode("raw"); }}>Cancel</Button>
            </>
          ) : (
            <>
              {m.status === "draft" && (
                <Button size="sm" disabled={pending} onClick={() => run(() => approveEmails([m.id]))}>
                  <Check aria-hidden /> Approve
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={pending} onClick={() => setMode("edit")}><Pencil aria-hidden /> Edit</Button>
              {m.status === "draft" && (
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => rejectEmails([m.id]))}><X aria-hidden /> Reject</Button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function ApproveAllButton({ ids }: { ids: string[] }) {
  const { pending, run } = useAction();
  return (
    <Button size="sm" variant="outline" className="bg-card" disabled={pending} onClick={() => run(() => approveEmails(ids))}>
      <Check aria-hidden /> Approve all {ids.length}
    </Button>
  );
}
