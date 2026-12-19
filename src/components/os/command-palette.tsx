"use client";
// CommandPalette — global ⌘K / Ctrl+K (or "/") launcher: jump to any section or agent, or run a real workforce action.
// Every action calls the same /api/workforce/actions endpoint as the page buttons; destructive ones confirm first.
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Bot, CheckCheck, CornerDownLeft, Database, Octagon, PanelLeft, Play, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { act } from "@/components/pw/act";
import { useLive } from "@/components/pw/live";
import { cx } from "@/components/pw/ui";
import { haptic } from "./haptics";
import { NAV } from "./nav";
import { toast } from "./toaster";
import { useDialog } from "./use-dialog";

interface Cmd { id: string; label: string; group: string; icon: ReactNode; keywords?: string; hint?: string; run: () => void | Promise<void> }

export function useCommandHotkey(open: () => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable=true]");
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); open(); }
      else if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); open(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [open]);
}

export function CommandPalette({ open, onClose, onToggleSidebar }: { open: boolean; onClose: () => void; onToggleSidebar?: () => void }) {
  const router = useRouter();
  const { snap } = useLive();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const ref = useDialog(open, onClose);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();

  useEffect(() => { if (open) { setQ(""); setSel(0); } }, [open]);

  const run = async (label: string, action: string, input: Record<string, unknown> = {}) => {
    try { await act(action, input); haptic("success"); toast(label); router.refresh(); }
    catch (e) { haptic("warning"); toast(e instanceof Error ? e.message : String(e), "error"); }
  };

  const cmds = useMemo<Cmd[]>(() => {
    const go = (href: string) => () => router.push(href);
    const paused = !!snap?.globalPause;
    const list: Cmd[] = [
      ...NAV.map((n) => ({ id: n.href, label: n.label, group: "Go to", icon: <n.icon size={16} />, keywords: `${n.short} ${n.keywords ?? ""}`, run: go(n.href) })),
      { id: "/store", label: "PixelSpun.com storefront", group: "Go to", icon: <ArrowUpRight size={16} />, keywords: "shop public", run: go("/store") },
      { id: "/feed", label: "Contract Atlas", group: "Go to", icon: <ArrowUpRight size={16} />, keywords: "procurement atlas", run: go("/feed") },
      { id: "a:queue", label: "Run agent queue now", group: "Actions", icon: <Play size={16} />, keywords: "jobs execute work", run: () => run("Agent queue run started", "run_queue", { max: 10 }) },
      { id: "a:read", label: "Mark all notifications read", group: "Actions", icon: <CheckCheck size={16} />, run: () => run("Notifications marked read", "mark_read") },
      {
        id: "a:stop", label: paused ? "Resume workforce" : "Emergency stop — pause all agents", group: "Actions", icon: <Octagon size={16} />, keywords: "pause halt kill",
        run: () => { if (!paused && !window.confirm("EMERGENCY STOP: pause the entire workforce? Running tasks stop at their next checkpoint and no queued work starts.")) return; return run(paused ? "Workforce resumed" : "Workforce paused", "global_pause", { paused: !paused }); },
      },
      ...(onToggleSidebar ? [{ id: "a:sidebar", label: "Toggle sidebar", group: "Interface", icon: <PanelLeft size={16} />, keywords: "collapse expand navigation", hint: "⌘B", run: onToggleSidebar }] : []),
    ];
    if (snap?.env === "demo") list.push({ id: "a:seed", label: "Reset demonstration data", group: "Actions", icon: <Database size={16} />, keywords: "seed demo sample", run: () => { if (!window.confirm("Reset the demonstration environment and reload sample data?")) return; return run("Demonstration data loaded", "seed_demo"); } });
    for (const a of snap?.agents ?? []) list.push({ id: `ag:${a.id}`, label: `${a.id}`, group: "Agents", icon: <Bot size={16} />, keywords: `${a.state} ${a.task ?? ""} agent level ${a.level}`, hint: a.state.replace("_", " "), run: go(`/workforce/agents/${a.id}`) });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, onToggleSidebar]);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const hits = t.length ? cmds.filter((c) => { const hay = `${c.label} ${c.keywords ?? ""} ${c.group}`.toLowerCase(); return t.every((x) => hay.includes(x)); }) : cmds.filter((c) => c.group !== "Agents");
    return hits.slice(0, 40);
  }, [q, cmds]);
  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" }); }, [sel]);

  const choose = (c: Cmd | undefined) => { if (!c) return; haptic("light"); onClose(); void c.run(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); choose(results[sel]); }
  };

  let lastGroup = "";
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="os-portal fixed inset-0 z-[85] flex items-start justify-center px-3 pt-[12vh]">
          <motion.div aria-hidden className="absolute inset-0 bg-black/55 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="Command palette" tabIndex={-1}
            initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.985, transition: { duration: 0.2 } }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="os-glass-strong relative w-full max-w-[620px] overflow-hidden rounded-[24px] outline-none">
            <div className="flex items-center gap-3 px-4">
              <Search size={17} className="shrink-0 text-os-text2" aria-hidden />
              <input
                data-autofocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
                role="combobox" aria-expanded="true" aria-controls={id} aria-activedescendant={results[sel] ? `${id}-${sel}` : undefined} aria-autocomplete="list"
                placeholder="Search sections, agents and actions…" className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-os-text outline-none placeholder:text-os-text2/80 pointer-coarse:text-[16px]"
              />
              <kbd className="hidden rounded-md border border-white/10 px-1.5 py-0.5 font-sans text-[11px] text-os-text2 sm:inline">Esc</kbd>
            </div>
            <div className="os-hairline" />
            <ul id={id} ref={listRef} role="listbox" aria-label="Commands" className="max-h-[min(56vh,440px)] overflow-y-auto overscroll-contain p-2">
              {results.length === 0 && <li className="px-3 py-10 text-center text-[13px] text-os-text2">No matches for “{q}”.</li>}
              {results.map((c, i) => {
                const header = c.group !== lastGroup ? (lastGroup = c.group) : null;
                return (
                  <li key={c.id} role="presentation">
                    {header && <div role="presentation" className="px-3 pb-1 pt-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-os-text2">{header}</div>}
                    <div id={`${id}-${i}`} data-i={i} role="option" aria-selected={i === sel} onMouseMove={() => setSel(i)} onClick={() => choose(c)}
                      className={cx("flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-[13.5px] transition-colors duration-150 pointer-coarse:min-h-12", i === sel ? "bg-white/[0.07] text-os-text" : "text-os-text/85")}>
                      <span className={cx("shrink-0", i === sel ? "text-os-accent" : "text-os-text2")}>{c.icon}</span>
                      <span className="min-w-0 flex-1 truncate">{c.label}</span>
                      {c.hint && <span className="shrink-0 text-[11.5px] capitalize text-os-text2">{c.hint}</span>}
                      {i === sel && <CornerDownLeft size={13} className="shrink-0 text-os-text2" aria-hidden />}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="hidden items-center gap-4 border-t border-white/[0.06] px-4 py-2 text-[11px] text-os-text2 sm:flex">
              <span>↑↓ navigate</span><span>↵ select</span><span>esc close</span><span className="ml-auto">⌘K anywhere</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
