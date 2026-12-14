"use client";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useTransform, animate } from "motion/react";
import { ArrowLeft, Check, ChevronUp, Info, RotateCcw, X, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, useApi } from "@/lib/client";
import { Badge, Button, StatusBadge, Textarea, cn, Notice, Skeleton } from "../ui";
import { REVISION_CHIPS } from "./actions";
import { QcPanel, EconomicsPanel } from "./info";
import type { DesignCardData } from "./types";
import { usd } from "@/lib/format";

type Sheet = null | { kind: "approve" | "reject" | "revise" | "details"; d: DesignCardData };

/** iPhone-first approval queue. Swipe right = approve, left = reject, up = details. Every decision is confirmed. */
export function SwipeReview({ token }: { token?: string }) {
  const path = `/api/review${token ? `?t=${encodeURIComponent(token)}` : ""}`;
  const q = useApi<{ queue: DesignCardData[]; mode: string; expiresAt?: string }>(path, { refetchInterval: 20_000 });
  const settings = useApi<{ settings: { mobile: { autoAdvance: boolean; swipeGestures: boolean } } }>(token ? null : "/api/settings");
  const [done, setDone] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState<Sheet>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState({ approved: 0, rejected: 0, revised: 0 });
  const swipe = settings.data?.settings.mobile.swipeGestures ?? true;
  const queue = useMemo(() => (q.data?.queue ?? []).filter((d) => !done.has(d.id) && d.status === "pending_approval"), [q.data, done]);
  const cur = queue[0];
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rot = useTransform(x, [-240, 240], [-12, 12]);
  const approveOpacity = useTransform(x, [30, 120], [0, 1]);
  const rejectOpacity = useTransform(x, [-120, -30], [1, 0]);
  const reset = () => {
    animate(x, 0, { type: "spring", stiffness: 400, damping: 32 });
    animate(y, 0, { type: "spring", stiffness: 400, damping: 32 });
  };
  useEffect(() => {
    x.set(0);
    y.set(0);
  }, [cur?.id, x, y]);

  const decide = async (kind: "approve" | "reject" | "revise", d: DesignCardData) => {
    setBusy(true);
    try {
      await api("/api/review", { body: { t: token, designId: d.id, versionId: d.currentVersionId, decision: kind, note: note || undefined, confirm: true } });
      toast.success(kind === "approve" ? "Approved" : kind === "reject" ? "Rejected" : "Revision requested");
      setStats((s) => ({ ...s, [kind === "approve" ? "approved" : kind === "reject" ? "rejected" : "revised"]: s[kind === "approve" ? "approved" : kind === "reject" ? "rejected" : "revised"] + 1 }));
      setSheet(null);
      setNote("");
      if (settings.data?.settings.mobile.autoAdvance !== false) setDone((s) => new Set(s).add(d.id));
      else q.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      reset();
    } finally {
      setBusy(false);
    }
  };

  const img = cur?.version?.urls.front ?? cur?.version?.urls.back ?? cur?.version?.artworkUrl;
  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col overflow-hidden bg-bg" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <header className="flex items-center gap-2 px-4 py-3">
        {!token && <a href="/approvals" className="rounded-md p-1 text-muted" aria-label="Back"><ArrowLeft className="h-5 w-5" /></a>}
        <div className="flex-1">
          <div className="text-sm font-semibold">Design review</div>
          <div className="text-[11px] text-muted">{queue.length} waiting · ✓{stats.approved} ✗{stats.rejected} ↺{stats.revised}</div>
        </div>
        {token && <Badge tone="blue"><ShieldCheck className="h-3 w-3" />Secure link</Badge>}
      </header>

      <div className="relative flex-1 px-4">
        {q.error ? (
          <Notice tone="red" title="Can't open the review queue">{q.error.message}</Notice>
        ) : q.isLoading ? (
          <Skeleton className="h-full rounded-3xl" />
        ) : !cur ? (
          <div className="grid h-full place-items-center text-center">
            <div>
              <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-green-100 text-ok dark:bg-green-500/10"><Check className="h-7 w-7" /></div>
              <div className="font-semibold">All caught up</div>
              <div className="mt-1 text-sm text-muted">No designs are waiting for approval.</div>
            </div>
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            <motion.div
              key={cur.id}
              className="absolute inset-x-4 inset-y-0 flex touch-none select-none flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-xl"
              style={{ x, y, rotate: rot }}
              drag={swipe && !sheet}
              dragSnapToOrigin={false}
              onDragEnd={(_, info) => {
                const dx = info.offset.x;
                const dy = info.offset.y;
                if (dx > 110) setSheet({ kind: "approve", d: cur });
                else if (dx < -110) setSheet({ kind: "reject", d: cur });
                else if (dy < -110) {
                  setSheet({ kind: "details", d: cur });
                  reset();
                } else reset();
              }}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ x: x.get() >= 0 ? 400 : -400, opacity: 0, transition: { duration: 0.2 } }}
            >
              <div className={cn("relative min-h-0 flex-1", !cur.version?.urls.front && "checker")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img && <img src={img} alt={cur.name} draggable={false} className="h-full w-full object-contain" />}
                <motion.div style={{ opacity: approveOpacity }} className="pointer-events-none absolute left-4 top-4 rotate-[-10deg] rounded-lg border-4 border-ok px-3 py-1 text-2xl font-black text-ok">APPROVE</motion.div>
                <motion.div style={{ opacity: rejectOpacity }} className="pointer-events-none absolute right-4 top-4 rotate-[10deg] rounded-lg border-4 border-bad px-3 py-1 text-2xl font-black text-bad">REJECT</motion.div>
              </div>
              <div className="space-y-1.5 border-t border-line p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="truncate text-lg font-semibold">{cur.name}</div>
                  <StatusBadge status={cur.status} />
                </div>
                <div className="flex flex-wrap gap-1">
                  <Badge tone={cur.version?.qc?.passed ? "green" : "red"}>QC {cur.version?.qc?.score ?? "—"}</Badge>
                  <Badge tone={cur.ipStatus === "clear" ? "green" : cur.ipStatus === "flagged" ? "red" : "amber"}>IP {cur.ipStatus}</Badge>
                  <Badge>v{cur.versionNumber}</Badge>
                  <Badge tone="green">{usd(cur.economics.contribution)} profit</Badge>
                </div>
                <button onClick={() => setSheet({ kind: "details", d: cur })} className="flex w-full items-center justify-center gap-1 pt-1 text-xs text-muted"><ChevronUp className="h-3.5 w-3.5" />Swipe up for details</button>
              </div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {cur && (
        <div className="grid grid-cols-4 gap-2 px-4 py-4">
          <RoundBtn label="Reject" className="bg-red-50 text-bad dark:bg-red-500/10" onClick={() => setSheet({ kind: "reject", d: cur })}><X className="h-6 w-6" /></RoundBtn>
          <RoundBtn label="Revise" className="bg-amber-50 text-warn dark:bg-amber-500/10" onClick={() => setSheet({ kind: "revise", d: cur })}><RotateCcw className="h-5 w-5" /></RoundBtn>
          <RoundBtn label="Details" className="bg-surface-2 text-muted" onClick={() => setSheet({ kind: "details", d: cur })}><Info className="h-5 w-5" /></RoundBtn>
          <RoundBtn label="Approve" className="bg-green-50 text-ok dark:bg-green-500/10" onClick={() => setSheet({ kind: "approve", d: cur })}><Check className="h-6 w-6" /></RoundBtn>
        </div>
      )}

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { setSheet(null); reset(); }} />
            <motion.div role="dialog" aria-modal="true" className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[85dvh] max-w-md overflow-y-auto rounded-t-3xl border border-line bg-surface p-5" style={{ paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }} initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
              {sheet.kind === "details" ? (
                <div className="space-y-4">
                  <div className="text-lg font-semibold">{sheet.d.name}</div>
                  <QcPanel v={sheet.d.version} />
                  <EconomicsPanel d={sheet.d} />
                  <a href={`/designs/${sheet.d.id}/preview${token ? `?t=${encodeURIComponent(token)}` : ""}`} className="block text-center text-sm font-medium text-info">Open full preview →</a>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-lg font-semibold">{sheet.kind === "approve" ? `Approve v${sheet.d.versionNumber}?` : sheet.kind === "reject" ? "Reject this design?" : "Request a revision"}</div>
                  <p className="text-sm text-muted">{sheet.kind === "approve" ? `“${sheet.d.name}” will be locked exactly as shown. Approval does not publish it.` : sheet.kind === "reject" ? `“${sheet.d.name}” leaves the queue.` : "A new version is generated; this one is kept."}</p>
                  {sheet.kind === "approve" && sheet.d.ipStatus === "flagged" && <Notice tone="red">IP screen flagged this design. Approve it from the desktop Approval Center (owner override).</Notice>}
                  {sheet.kind === "revise" && <div className="flex flex-wrap gap-1.5">{REVISION_CHIPS.slice(0, 10).map((c) => <button key={c} onClick={() => setNote((t) => (t ? `${t}. ${c}` : c))} className="rounded-full border border-line px-2.5 py-1 text-xs">{c}</button>)}</div>}
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={sheet.kind === "revise" ? "What should change?" : "Note (optional)"} className="min-h-16 text-base" />
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button size="lg" variant="outline" onClick={() => { setSheet(null); reset(); }}>Cancel</Button>
                    <Button size="lg" loading={busy} disabled={(sheet.kind === "revise" && !note.trim()) || (sheet.kind === "approve" && sheet.d.ipStatus === "flagged")} variant={sheet.kind === "approve" ? "success" : sheet.kind === "reject" ? "danger" : "primary"} onClick={() => decide(sheet.kind as "approve" | "reject" | "revise", sheet.d)}>
                      {sheet.kind === "approve" ? "Approve" : sheet.kind === "reject" ? "Reject" : "Send"}
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
function RoundBtn({ children, label, onClick, className }: { children: React.ReactNode; label: string; onClick: () => void; className?: string }) {
  return (
    <button onClick={onClick} aria-label={label} className="flex flex-col items-center gap-1 text-[11px] text-muted">
      <span className={cn("grid h-14 w-14 place-items-center rounded-full shadow-sm transition-transform active:scale-95", className)}>{children}</span>
      {label}
    </button>
  );
}
