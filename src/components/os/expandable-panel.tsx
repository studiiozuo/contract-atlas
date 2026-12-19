"use client";
// ExpandablePanel — opens a widget's detail view as an accessible modal: centered glass panel on desktop/tablet,
// full-height sheet on phones. 280 ms enter, 200 ms exit; Escape, the close button or the backdrop dismiss it.
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "./use-dialog";

export function ExpandablePanel({ open, onClose, title, eyebrow, children, actions }: { open: boolean; onClose: () => void; title: ReactNode; eyebrow?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  const ref = useDialog(open, onClose);
  const id = useId();
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="os-portal fixed inset-0 z-[70] flex items-end justify-center bg-transparent sm:items-center sm:p-6">
          <motion.div aria-hidden className="absolute inset-0 bg-black/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.div
            ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.99, transition: { duration: 0.2 } }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="os-glass-strong relative flex max-h-[92dvh] w-full flex-col rounded-t-[28px] outline-none sm:max-h-[86vh] sm:max-w-5xl sm:rounded-[28px]"
          >
            <div aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-full bg-white/15 sm:hidden" />
            <header className="flex items-start gap-3 px-5 pb-3 pt-4 sm:px-6 sm:pt-5">
              <div className="min-w-0 flex-1">
                {eyebrow && <div className="os-label">{eyebrow}</div>}
                <h2 id={id} className="truncate text-[18px] font-semibold tracking-[-0.02em]">{title}</h2>
              </div>
              {actions}
              <button data-autofocus onClick={onClose} aria-label="Close details" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.07] text-os-text2 transition hover:bg-white/[0.06] hover:text-os-text pointer-coarse:h-11 pointer-coarse:w-11"><X size={16} /></button>
            </header>
            <div className="os-hairline" />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 os-safe-bottom">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
