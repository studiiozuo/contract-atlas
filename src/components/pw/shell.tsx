"use client";
// Workforce shell on PixelSpun OS: floating navigation, floating command bar, command palette, notification center.
import { AnimatePresence, motion } from "framer-motion";
import { Command, Octagon, Play, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BrandMark, FloatingNavigation } from "@/components/os/floating-navigation";
import { CommandPalette, useCommandHotkey } from "@/components/os/command-palette";
import { NotificationCenter } from "@/components/os/notification-center";
import { Toaster, toast } from "@/components/os/toaster";
import { haptic } from "@/components/os/haptics";
import { act } from "./act";
import { LiveProvider, useLive } from "./live";
import { cx } from "./ui";

const SIDEBAR_KEY = "pixelspun-os:sidebar-collapsed";

/** Emergency stop with an optimistic state flip; rolls back and reports if the server refuses. */
function EmergencyStop() {
  const { snap } = useLive();
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const paused = optimistic ?? !!snap?.globalPause;
  useEffect(() => { if (optimistic !== null && snap && snap.globalPause === optimistic) setOptimistic(null); }, [snap, optimistic]);
  const toggle = async () => {
    if (!paused && !confirm("EMERGENCY STOP: pause the entire workforce? Running tasks stop at their next checkpoint and no queued work starts.")) return;
    const next = !paused;
    setOptimistic(next);
    setBusy(true);
    haptic(next ? "warning" : "success");
    try { await act("global_pause", { paused: next }); toast(next ? "Workforce paused" : "Workforce resumed"); }
    catch (e) { setOptimistic(null); toast(e instanceof Error ? e.message : String(e), "error"); }
    finally { setBusy(false); }
  };
  return (
    <button type="button" disabled={busy || !snap} onClick={toggle} title={paused ? "Resume the workforce" : "Pause all agents immediately"} aria-pressed={paused}
      className={cx("inline-flex min-h-9 shrink-0 items-center gap-2 rounded-xl px-3 text-[12.5px] font-medium transition duration-200 active:scale-[0.98] disabled:opacity-60 pointer-coarse:min-h-11",
        paused ? "bg-os-success text-os-ink" : "border border-os-danger/35 bg-os-danger/[0.08] text-os-danger hover:bg-os-danger/[0.14]")}>
      {paused ? <Play size={14} aria-hidden /> : <Octagon size={14} aria-hidden />}
      <span className="sm:hidden">{paused ? "Resume" : "Stop"}</span>
      <span className="hidden sm:inline">{paused ? "Resume workforce" : "Emergency stop"}</span>
    </button>
  );
}

function Celebrations() {
  const { snap } = useLive();
  const [dismissed, setDismissed] = useState<string>("");
  const p = snap?.celebrations.promotions ?? [];
  const u = snap?.celebrations.upgrades ?? [];
  const key = [...p.map((x) => x.id), ...u.map((x) => x.id)].join(",");
  const open = !!key && key !== dismissed;
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[60] grid place-items-center bg-black/65 p-4 backdrop-blur-sm" onClick={() => { setDismissed(key); haptic("success"); act("ack_celebrations").catch(() => {}); }}>
          <motion.div initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="os-glass-strong max-w-md rounded-[28px] p-7 text-center">
            <div className="os-label">{snap?.env === "demo" ? "Demonstration · " : ""}Verified progress</div>
            {u.map((x) => (
              <div key={x.id} className="mt-3">
                <div className="text-[22px] font-semibold tracking-[-0.02em]">HQ upgraded: {x.name}</div>
                <div className="text-[13px] text-os-text2">Level {x.level} unlocked at ${x.verifiedRevenueUsd.toLocaleString()} verified net revenue</div>
              </div>
            ))}
            {p.slice(0, 4).map((x) => (
              <div key={x.id} className="mt-3">
                <div className="text-[17px] font-semibold">{x.agentId} promoted to {x.rank}</div>
                <div className="text-[13px] text-os-text2">Level {x.fromLevel} → {x.toLevel}</div>
              </div>
            ))}
            {p.length > 4 && <div className="mt-2 text-[12.5px] text-os-text2">+{p.length - 4} more promotions</div>}
            <div className="mt-5 text-[12px] text-os-text2">Tap anywhere to continue</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CommandBar({ onSearch }: { onSearch: () => void }) {
  const { snap, connected } = useLive();
  const demo = snap?.env !== "live";
  const queue = snap ? snap.queue.queued + snap.queue.leased : null;
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5">
      <div className="os-glass-strong flex h-14 items-center gap-2 rounded-[20px] pl-3 pr-2 sm:gap-3">
        <div className="min-w-0 shrink-0 lg:hidden"><BrandMark collapsed /></div>
        <button type="button" onClick={onSearch} aria-label="Open command palette" aria-keyshortcuts="Meta+K Control+K"
          className="group flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-white/[0.06] bg-black/20 px-3 text-left text-[13px] text-os-text2 transition hover:border-white/[0.12] hover:text-os-text pointer-coarse:h-11 sm:max-w-md">
          <Search size={15} className="shrink-0" aria-hidden />
          <span className="truncate"><span className="sm:hidden">Search</span><span className="hidden sm:inline">Search or run a command…</span></span>
          <kbd className="ml-auto hidden items-center gap-0.5 rounded-md border border-white/10 px-1.5 py-0.5 font-sans text-[11px] sm:inline-flex"><Command size={11} aria-hidden />K</kbd>
        </button>
        <div className="hidden min-w-0 flex-1 items-center justify-end gap-2 text-[12px] xl:flex">
          <span className={cx("rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-[0.06em]", demo ? "border-os-warning/30 text-os-warning" : "border-os-success/30 text-os-success")}>{demo ? "DEMO" : "LIVE"}</span>
          <span className="rounded-full border border-white/[0.07] px-2.5 py-1 text-[11px] capitalize text-os-text2">{snap?.mode ?? "…"} mode</span>
          <span className="flex items-center gap-1.5 rounded-full border border-white/[0.07] px-2.5 py-1 text-[11px] text-os-text2" title="Realtime connection to the workforce event stream">
            <span className={cx("h-1.5 w-1.5 rounded-full", connected ? "os-live-dot bg-os-success" : "bg-os-text2")} />
            {connected ? "Realtime" : "Connecting"} · queue <span className="tabular-nums text-os-text">{queue ?? "—"}</span>
          </span>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 xl:ml-0">
          {demo && <Link href="/workforce/settings#live" className="hidden min-h-9 items-center rounded-xl border border-os-success/30 px-3 text-[12.5px] font-medium text-os-success transition hover:bg-os-success/[0.08] 2xl:inline-flex">Enable live workforce</Link>}
          <EmergencyStop />
          <NotificationCenter />
        </div>
      </div>
      {demo && (
        <p className="mx-auto mt-2 flex w-fit max-w-full items-center gap-2 rounded-full border border-os-warning/20 bg-os-warning/[0.06] px-3 py-1 text-center text-[11px] font-medium text-os-warning">
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-os-warning" />
          <span className="truncate sm:whitespace-normal">Demonstration environment — sample data, simulated agent output, isolated from live operations</span>
        </p>
      )}
    </header>
  );
}

export function WorkforceShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [palette, setPalette] = useState(false);
  useEffect(() => { try { setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "1"); } catch { /* storage unavailable */ } }, []);
  const toggle = useCallback(() => setCollapsed((c) => { try { localStorage.setItem(SIDEBAR_KEY, c ? "0" : "1"); } catch { /* ignore */ } return !c; }), []);
  const openPalette = useCallback(() => { setPalette(true); haptic("light"); }, []);
  useCommandHotkey(openPalette);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.key === "b" || e.key === "B") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); toggle(); } };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [toggle]);
  return (
    <LiveProvider>
      <div className="pw pw-grid-bg relative flex min-h-dvh">
        <a href="#pw-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-xl focus:bg-os-accent focus:px-3 focus:py-2 focus:text-os-ink">Skip to content</a>
        <div aria-hidden className="os-ambient" />
        <FloatingNavigation path={path} collapsed={collapsed} onToggle={toggle} />
        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          <CommandBar onSearch={openPalette} />
          <main id="pw-main" tabIndex={-1} className="min-w-0 flex-1 px-3 pb-32 pt-5 outline-none sm:px-5 lg:pb-10">{children}</main>
        </div>
        <Celebrations />
        <CommandPalette open={palette} onClose={() => setPalette(false)} onToggleSidebar={toggle} />
        <Toaster />
      </div>
    </LiveProvider>
  );
}
