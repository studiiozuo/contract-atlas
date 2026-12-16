"use client";
// Small UI kit for the funding command center: compact, high-contrast, terminal-like.
import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "../ui";
import type { FundingState } from "@/lib/funding/state";

export type S = FundingState;
export type Lead = S["leads"][number];
export type Deal = S["deals"][number];
export type Comm = S["comms"][number];

export { cn };

export const usd = (n?: number | null, compact = true) => {
  if (n === undefined || n === null || Number.isNaN(n)) return "—";
  if (!compact || Math.abs(n) < 1000) return `$${Math.round(n).toLocaleString("en-US")}`;
  const a = Math.abs(n);
  const [d, s] = a >= 1e6 ? [1e6, "M"] : [1e3, "K"];
  const v = Math.round((a / d) * 10) / 10;
  return `$${Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1)}${s}`;
};
export const range = (a?: number, b?: number) => (a === undefined && b === undefined ? "—" : a !== undefined && b !== undefined && a !== b ? `${usd(a)}–${usd(b)}` : usd(b ?? a));
export const day = (s?: string) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Los_Angeles" }) : "—");
// Relative times depend on the clock, so they render only after hydration (server and client HTML must match).
let hydrated = false;
export const markHydrated = () => {
  hydrated = true;
};
export const ago = (s?: string) => {
  if (!s || !hydrated) return "—";
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h` : `${Math.round(h / 24)}d`;
};
export const agoText = (s?: string) => {
  const a = ago(s);
  return a === "—" ? "—" : a === "now" ? "just now" : `${a} ago`;
};
export const daysLeft = (s?: string) => (s && hydrated ? Math.ceil((new Date(s).getTime() - Date.now()) / 86_400_000) : null);

export async function call<T = unknown>(url: string, body?: unknown, method = "POST"): Promise<T> {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? `HTTP ${r.status}`);
  return j as T;
}

export function Pill({ children, tone = "n", title }: { children: ReactNode; tone?: "n" | "a" | "p" | "w" | "r"; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded px-1.5 py-px text-[11px] font-medium leading-4",
        tone === "n" && "bg-panel-2 text-muted",
        tone === "a" && "bg-accent/15 text-accent",
        tone === "p" && "bg-pos/15 text-pos",
        tone === "w" && "bg-warn/15 text-warn",
        tone === "r" && "bg-neg/15 text-neg",
      )}
    >
      {children}
    </span>
  );
}

export function ScorePill({ q }: { q?: Lead["qualification"] }) {
  if (!q) return <Pill>unscored</Pill>;
  const tone = q.tier === "immediate" ? "p" : q.tier === "high" ? "a" : q.tier === "secondary" ? "w" : "n";
  return (
    <Pill tone={tone} title={`${q.priorityRuleLabel} · heuristic score, not a probability`}>
      <span className="num">{q.total}</span>
    </Pill>
  );
}

export function B({ children, onClick, kind = "d", disabled, title, className, type = "button" }: { children: ReactNode; onClick?: () => void; kind?: "d" | "p" | "x" | "g"; disabled?: boolean; title?: string; className?: string; type?: "button" | "submit" }) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40",
        kind === "d" && "border border-line bg-panel-2 text-fg hover:border-muted",
        kind === "p" && "bg-accent text-white hover:brightness-110",
        kind === "x" && "border border-neg/40 text-neg hover:bg-neg/10",
        kind === "g" && "text-muted hover:text-fg",
        className,
      )}
    >
      {children}
    </button>
  );
}

export const inputCls = "w-full rounded-md border border-line bg-bg px-2.5 py-2 text-[14px] text-fg outline-none placeholder:text-muted/70 focus:border-accent";

/** Bottom sheet on phones, right-hand drawer on larger screens. */
export function Drawer({ open, onClose, title, sub, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end sm:items-stretch" role="dialog" aria-modal="true">
      <button aria-label="Close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className={cn("relative flex max-h-[92dvh] w-full flex-col rounded-t-xl border-t border-line bg-panel sm:max-h-none sm:rounded-none sm:border-l sm:border-t-0", wide ? "sm:w-[640px]" : "sm:w-[520px]")}>
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-[16px] font-semibold">{title}</div>
            {sub && <div className="mt-0.5 text-[12.5px] text-muted">{sub}</div>}
          </div>
          <button onClick={onClose} className="-mr-1 rounded p-1.5 text-muted hover:text-fg" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</h3>
        {right}
      </div>
      {children}
    </div>
  );
}

export function KV({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line/60 py-1.5 text-[13px] last:border-0">
      <span className="shrink-0 text-muted">{k}</span>
      <span className="min-w-0 text-right">{v}</span>
    </div>
  );
}

export const Ext = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-accent hover:underline">
    {children}
  </a>
);
