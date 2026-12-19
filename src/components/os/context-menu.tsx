"use client";
// ContextMenu — positioned menu opened by right-click / long-press (contextmenu event) or a "⋯" button.
// Arrow keys move, Enter/Space activates, Escape or an outside click closes. Items may be radio-style.
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/components/pw/ui";
import { haptic } from "./haptics";

export type MenuEntry =
  | { type?: "item"; id: string; label: string; icon?: ReactNode; onSelect: () => void; checked?: boolean; danger?: boolean; disabled?: boolean; hint?: string }
  | { type: "separator"; id: string }
  | { type: "label"; id: string; label: string };

export function useContextMenu() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  return {
    at,
    close: () => setAt(null),
    openAt: (x: number, y: number) => { haptic("light"); setAt({ x, y }); },
    openFrom: (el: HTMLElement) => { const r = el.getBoundingClientRect(); haptic("light"); setAt({ x: r.right, y: r.bottom + 6 }); },
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); haptic("light"); setAt({ x: e.clientX, y: e.clientY }); },
  };
}

export function ContextMenu({ at, onClose, items, label }: { at: { x: number; y: number } | null; onClose: () => void; items: MenuEntry[]; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  useLayoutEffect(() => {
    if (!at || !ref.current) return;
    const { width, height } = ref.current.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.min(at.x - (at.x > window.innerWidth / 2 ? width : 0), window.innerWidth - width - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - height - 8)) });
  }, [at]);
  useEffect(() => {
    if (!at) return;
    const opener = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("[role^=menuitem]:not([aria-disabled=true])")?.focus());
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      const els = [...(ref.current?.querySelectorAll<HTMLElement>("[role^=menuitem]:not([aria-disabled=true])") ?? [])];
      const i = els.indexOf(document.activeElement as HTMLElement);
      if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); onClose(); opener?.focus(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
      else if (e.key === "Home") { e.preventDefault(); els[0]?.focus(); }
      else if (e.key === "End") { e.preventDefault(); els[els.length - 1]?.focus(); }
    };
    const scroll = () => onClose();
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", scroll);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key); window.removeEventListener("resize", scroll); };
  }, [at, onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {at && (
        <motion.div
          ref={ref} role="menu" aria-label={label}
          initial={{ opacity: 0, scale: 0.97, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          style={{ left: pos.left, top: pos.top }}
          className="os-glass-strong os-portal fixed z-[80] min-w-[220px] rounded-2xl p-1.5 text-[13px]"
        >
          {items.map((it) => {
            if (it.type === "separator") return <div key={it.id} role="separator" className="my-1 h-px bg-white/[0.07]" />;
            if (it.type === "label") return <div key={it.id} className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-os-text2">{it.label}</div>;
            const radio = it.checked !== undefined;
            return (
              <button
                key={it.id} type="button" role={radio ? "menuitemradio" : "menuitem"} aria-checked={radio ? it.checked : undefined} aria-disabled={it.disabled || undefined} tabIndex={-1}
                onClick={() => { if (it.disabled) return; haptic("light"); onClose(); it.onSelect(); }}
                className={cx("flex min-h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-left outline-none transition-colors duration-200 focus:bg-white/[0.07] hover:bg-white/[0.06] pointer-coarse:min-h-11", it.danger ? "text-os-danger" : "text-os-text", it.disabled && "opacity-40")}
              >
                <span className="grid w-4 place-items-center text-os-text2">{radio ? (it.checked ? <Check size={14} className="text-os-accent" /> : null) : it.icon}</span>
                <span className="flex-1">{it.label}</span>
                {it.hint && <kbd className="font-sans text-[11px] text-os-text2">{it.hint}</kbd>}
              </button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
