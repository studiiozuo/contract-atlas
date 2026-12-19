"use client";
// NotificationCenter — bell trigger + slide-over panel (bottom sheet on phones) fed by the realtime snapshot.
// Marking read is optimistic: the UI updates immediately and rolls back if the server rejects the change.
import { AnimatePresence, motion } from "framer-motion";
import { Bell, CheckCheck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { act } from "@/components/pw/act";
import { useLive } from "@/components/pw/live";
import { ago, cx } from "@/components/pw/ui";
import { haptic } from "./haptics";
import { toast } from "./toaster";
import { useDialog } from "./use-dialog";

export function NotificationCenter() {
  const { snap } = useLive();
  const [open, setOpen] = useState(false);
  const [locallyRead, setLocallyRead] = useState<Set<string>>(new Set());
  const ref = useDialog(open, () => setOpen(false));
  const id = useId();
  const list = (snap?.notifications ?? []).map((n) => (locallyRead.has(n.id) ? { ...n, read: true } : n));
  const unread = Math.max(0, (snap?.unread ?? 0) - (snap?.notifications ?? []).filter((n) => !n.read && locallyRead.has(n.id)).length);
  // Once the server agrees, drop the optimistic overrides.
  useEffect(() => { setLocallyRead((s) => (s.size ? new Set([...s].filter((x) => snap?.notifications.some((n) => n.id === x && !n.read))) : s)); }, [snap]);

  const markRead = async (ids?: string[]) => {
    const target = ids ?? list.filter((n) => !n.read).map((n) => n.id);
    if (!target.length) return;
    setLocallyRead((s) => new Set([...s, ...target]));
    haptic("light");
    try { await act("mark_read", ids ? { ids } : {}); }
    catch (e) { setLocallyRead((s) => new Set([...s].filter((x) => !target.includes(x)))); toast(e instanceof Error ? e.message : "Could not update notifications", "error"); }
  };

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); haptic("light"); }} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-haspopup="dialog"
        className="relative grid h-9 w-9 place-items-center rounded-xl text-os-text2 transition hover:bg-white/[0.06] hover:text-os-text pointer-coarse:h-11 pointer-coarse:w-11">
        <Bell size={17} aria-hidden />
        {unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-os-accent px-1 text-[9.5px] font-semibold text-os-ink tabular-nums">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {open && (
            <div className="os-portal fixed inset-0 z-[70]">
              <motion.div aria-hidden className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => setOpen(false)} />
              <motion.aside ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
                initial={{ x: 24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 24, opacity: 0, transition: { duration: 0.2 } }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="os-glass-strong absolute inset-x-2 bottom-2 top-auto flex max-h-[80dvh] flex-col rounded-[28px] outline-none sm:inset-y-3 sm:left-auto sm:right-3 sm:max-h-none sm:w-[400px]">
                <header className="flex items-center gap-2 px-5 pb-3 pt-5">
                  <h2 id={id} className="flex-1 text-[16px] font-semibold tracking-[-0.01em]">Notifications</h2>
                  <button type="button" onClick={() => markRead()} disabled={!unread} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] text-os-info transition hover:bg-white/[0.05] disabled:opacity-40"><CheckCheck size={14} aria-hidden />Mark all read</button>
                  <button type="button" data-autofocus onClick={() => setOpen(false)} aria-label="Close notifications" className="grid h-9 w-9 place-items-center rounded-xl text-os-text2 hover:bg-white/[0.06] pointer-coarse:h-11 pointer-coarse:w-11"><X size={16} /></button>
                </header>
                <div className="os-hairline" />
                <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 os-safe-bottom">
                  {list.length === 0 && <li className="px-4 py-12 text-center text-[13px] text-os-text2">You're all caught up.</li>}
                  {list.map((n) => (
                    <li key={n.id}>
                      <Link href={n.href ?? "/workforce"} onClick={() => { if (!n.read) markRead([n.id]); setOpen(false); }}
                        className={cx("flex gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-white/[0.04]", !n.read && "bg-os-accent/[0.05]")}>
                        <span aria-hidden className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-os-accent")} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-medium">{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</span>
                          <span className="block text-[12.5px] leading-snug text-os-text2">{n.body}</span>
                          <span className="mt-0.5 block text-[11px] text-os-text2/80">{ago(n.at)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
