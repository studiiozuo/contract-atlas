"use client";
// Toaster — transient confirmations/errors for actions run from the shell (command palette, notification center).
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { cx } from "@/components/pw/ui";

type Toast = { id: number; text: string; tone: "success" | "error" };
let seq = 0;
export function toast(text: string, tone: Toast["tone"] = "success") {
  window.dispatchEvent(new CustomEvent("os-toast", { detail: { id: ++seq, text, tone } }));
}

export function Toaster() {
  const [list, setList] = useState<Toast[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const t = (e as CustomEvent<Toast>).detail;
      setList((l) => [...l.slice(-2), t]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), 4200);
    };
    window.addEventListener("os-toast", on);
    return () => window.removeEventListener("os-toast", on);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[90] flex flex-col items-center gap-2 px-4 lg:bottom-6">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div key={t.id} initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            role={t.tone === "error" ? "alert" : "status"}
            className="os-glass-strong pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl px-4 py-2.5 text-[13px]">
            {t.tone === "error" ? <AlertTriangle size={15} className="shrink-0 text-os-danger" aria-hidden /> : <CheckCircle2 size={15} className="shrink-0 text-os-success" aria-hidden />}
            <span className={cx(t.tone === "error" && "text-os-text")}>{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
