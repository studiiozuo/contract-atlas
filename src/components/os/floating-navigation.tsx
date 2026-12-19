"use client";
// FloatingNavigation — collapsible glass side rail (≥1024 px) and a floating bottom bar with a "More" sheet (<1024 px).
// Every section is reachable on an iPhone: four primary tabs plus the full grouped list in the sheet.
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, ChevronsLeft, ChevronsRight, LayoutGrid, MoreHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { useLive } from "@/components/pw/live";
import { cx } from "@/components/pw/ui";
import { haptic } from "./haptics";
import { isActive, MOBILE_PRIMARY, NAV, type NavItem } from "./nav";
import { useDialog } from "./use-dialog";

const GROUPS = ["Command", "Operations", "Delivery", "Growth", "System"] as const;

function Badge({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return <span className={cx("grid h-[18px] min-w-[18px] place-items-center rounded-full bg-os-warning px-1 text-[10px] font-semibold tabular-nums text-os-ink", className)}>{n > 99 ? "99+" : n}<span className="sr-only"> pending</span></span>;
}

export function BrandMark({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link href="/workforce" className="flex min-w-0 items-center gap-3 rounded-xl" aria-label="PixelSpun OS home">
      <span aria-hidden className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-[11px] border border-white/10 bg-gradient-to-b from-[#2a2f3a] to-[#14171c] shadow-[0_1px_0_rgb(255_255_255/0.12)_inset,0_4px_12px_-4px_rgb(0_0_0/0.8)]">
        <span className="h-3.5 w-3.5 rotate-45 rounded-[3px] bg-gradient-to-br from-os-accent-hi to-os-accent shadow-[0_0_12px_rgb(165_180_252/0.45)]" />
      </span>
      {!collapsed && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[14px] font-semibold tracking-[-0.01em]">PixelSpun <span className="text-os-text2">OS</span></span>
          <span className="block truncate text-[11px] text-os-text2">Workforce</span>
        </span>
      )}
    </Link>
  );
}

export function SideRail({ path, collapsed, onToggle }: { path: string; collapsed: boolean; onToggle: () => void }) {
  const { snap } = useLive();
  const pending = snap?.pendingApprovals ?? 0;
  return (
    <aside aria-label="Primary" className={cx("sticky top-0 z-30 hidden h-dvh shrink-0 p-3 pr-0 transition-[width] duration-300 ease-[cubic-bezier(.22,1,.36,1)] lg:block", collapsed ? "w-[88px]" : "w-[264px]")}>
      <div className="os-glass flex h-full flex-col rounded-[24px]">
        <div className={cx("flex items-center gap-2 px-4 pb-3 pt-4", collapsed && "justify-center px-0")}><BrandMark collapsed={collapsed} /></div>
        <div className="os-hairline mx-4" />
        <nav className="os-scroll-none min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {GROUPS.map((g) => (
            <div key={g} className="mb-3">
              {!collapsed ? <div className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-[0.08em] text-os-text2/70">{g}</div> : <div className="mx-auto mb-1 h-px w-6 bg-white/[0.06]" />}
              <ul className="space-y-0.5">
                {NAV.filter((n) => n.group === g).map((n) => <RailLink key={n.href} n={n} on={isActive(path, n.href)} collapsed={collapsed} badge={n.href === "/workforce/approvals" ? pending : 0} />)}
              </ul>
            </div>
          ))}
        </nav>
        <div className="os-hairline mx-4" />
        <div className="space-y-0.5 p-3">
          <RailExternal href="/store" label="Storefront" collapsed={collapsed} />
          <RailExternal href="/feed" label="Contract Atlas" collapsed={collapsed} />
          <button type="button" onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} title={`${collapsed ? "Expand" : "Collapse"} sidebar (⌘B)`}
            className={cx("flex min-h-9 w-full items-center gap-3 rounded-xl px-2.5 text-[12.5px] text-os-text2 transition hover:bg-white/[0.04] hover:text-os-text", collapsed && "justify-center px-0")}>
            {collapsed ? <ChevronsRight size={16} aria-hidden /> : <><ChevronsLeft size={16} aria-hidden />Collapse</>}
          </button>
        </div>
      </div>
    </aside>
  );
}

function RailLink({ n, on, collapsed, badge }: { n: NavItem; on: boolean; collapsed: boolean; badge: number }) {
  return (
    <li>
      <Link href={n.href} aria-current={on ? "page" : undefined} title={collapsed ? n.label : undefined} aria-label={collapsed ? n.label : undefined}
        className={cx("group relative flex min-h-9 items-center gap-3 rounded-xl px-2.5 text-[13px] transition-colors duration-200",
          collapsed && "justify-center px-0",
          on ? "bg-white/[0.07] text-os-text shadow-[0_1px_0_rgb(255_255_255/0.05)_inset]" : "text-os-text2 hover:bg-white/[0.035] hover:text-os-text")}>
        {on && <motion.span layoutId="rail-active" aria-hidden className="absolute -left-3 top-2 bottom-2 w-[3px] rounded-r-full bg-os-accent" transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} />}
        <n.icon size={16} strokeWidth={on ? 2 : 1.75} className={cx("shrink-0", on && "text-os-accent")} aria-hidden />
        {!collapsed && <span className="truncate">{n.label}</span>}
        {badge > 0 && <Badge n={badge} className={collapsed ? "absolute right-1.5 top-0.5 scale-90" : "ml-auto"} />}
      </Link>
    </li>
  );
}
function RailExternal({ href, label, collapsed }: { href: string; label: string; collapsed: boolean }) {
  return (
    <Link href={href} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined} className={cx("flex min-h-9 items-center gap-3 rounded-xl px-2.5 text-[12.5px] text-os-text2 transition hover:bg-white/[0.04] hover:text-os-text", collapsed && "justify-center px-0")}>
      <ArrowUpRight size={15} aria-hidden />{!collapsed && label}
    </Link>
  );
}

export function BottomBar({ path }: { path: string }) {
  const { snap } = useLive();
  const [more, setMore] = useState(false);
  const pending = snap?.pendingApprovals ?? 0;
  useEffect(() => setMore(false), [path]);
  const primary = MOBILE_PRIMARY.map((h) => NAV.find((n) => n.href === h)!);
  const moreActive = !primary.some((n) => isActive(path, n.href));
  return (
    <>
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 os-safe-bottom lg:hidden">
        <ul className="os-glass-strong flex w-full max-w-md items-stretch justify-between rounded-[26px] p-1.5">
          {primary.map((n) => {
            const on = isActive(path, n.href);
            return (
              <li key={n.href} className="flex-1">
                <Link href={n.href} aria-current={on ? "page" : undefined} onClick={() => haptic("light")}
                  className={cx("relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-[20px] text-[10.5px] font-medium transition-colors duration-200", on ? "text-os-text" : "text-os-text2")}>
                  {on && <motion.span layoutId="bar-active" aria-hidden className="absolute inset-0 rounded-[20px] bg-white/[0.08]" transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} />}
                  <span className="relative"><n.icon size={20} strokeWidth={on ? 2 : 1.75} className={on ? "text-os-accent" : undefined} aria-hidden />{n.href === "/workforce/approvals" && <Badge n={pending} className="absolute -right-3 -top-1.5" />}</span>
                  <span className="relative">{n.short}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button type="button" onClick={() => { setMore(true); haptic("light"); }} aria-haspopup="dialog" aria-expanded={more}
              className={cx("relative flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-[20px] text-[10.5px] font-medium", moreActive ? "bg-white/[0.08] text-os-text" : "text-os-text2")}>
              <MoreHorizontal size={20} aria-hidden className={moreActive ? "text-os-accent" : undefined} /><span>More</span>
            </button>
          </li>
        </ul>
      </nav>
      <MoreSheet open={more} onClose={() => setMore(false)} path={path} pending={pending} />
    </>
  );
}

function MoreSheet({ open, onClose, path, pending }: { open: boolean; onClose: () => void; path: string; pending: number }) {
  const ref = useDialog(open, onClose);
  const id = useId();
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="os-portal fixed inset-0 z-[75] lg:hidden">
          <motion.div aria-hidden className="absolute inset-0 bg-black/55 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0, transition: { duration: 0.2 } }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="os-glass-strong absolute inset-x-2 bottom-2 flex max-h-[86dvh] flex-col rounded-[28px] outline-none">
            <div aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-full bg-white/20" />
            <header className="flex items-center gap-2 px-5 pb-2 pt-3">
              <LayoutGrid size={16} className="text-os-accent" aria-hidden />
              <h2 id={id} className="flex-1 text-[16px] font-semibold">All sections</h2>
              <button type="button" data-autofocus onClick={onClose} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-xl text-os-text2 hover:bg-white/[0.06]"><X size={18} /></button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3 os-safe-bottom">
              {GROUPS.map((g) => (
                <section key={g} className="mb-2">
                  <h3 className="px-2 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-os-text2">{g}</h3>
                  <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {NAV.filter((n) => n.group === g).map((n) => {
                      const on = isActive(path, n.href);
                      return (
                        <li key={n.href}>
                          <Link href={n.href} aria-current={on ? "page" : undefined} onClick={() => haptic("light")}
                            className={cx("flex min-h-12 items-center gap-2.5 rounded-2xl border px-3 text-[13px] transition", on ? "border-os-accent/30 bg-os-accent/10 text-os-text" : "border-white/[0.05] bg-white/[0.02] text-os-text/90 active:bg-white/[0.06]")}>
                            <n.icon size={17} className={on ? "text-os-accent" : "text-os-text2"} aria-hidden />
                            <span className="min-w-0 flex-1 truncate">{n.label}</span>
                            {n.href === "/workforce/approvals" && <Badge n={pending} />}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <Link href="/store" className="flex min-h-12 items-center gap-2 rounded-2xl border border-white/[0.05] px-3 text-[13px] text-os-text2"><ArrowUpRight size={16} aria-hidden />Storefront</Link>
                <Link href="/feed" className="flex min-h-12 items-center gap-2 rounded-2xl border border-white/[0.05] px-3 text-[13px] text-os-text2"><ArrowUpRight size={16} aria-hidden />Contract Atlas</Link>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function FloatingNavigation({ path, collapsed, onToggle }: { path: string; collapsed: boolean; onToggle: () => void }) {
  return <><SideRail path={path} collapsed={collapsed} onToggle={onToggle} /><BottomBar path={path} /></>;
}
