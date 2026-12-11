// PixelSpun UI kit (shadcn/ui-style primitives built on Tailwind tokens; no runtime dependency).
import Link from "next/link";
import type { ReactNode } from "react";
import { clsx } from "clsx";

export const cx = (...a: (string | false | null | undefined)[]) => clsx(a);

export const usd = (n: number | null | undefined, compact = false) =>
  n === null || n === undefined || !Number.isFinite(n) ? "—" : compact && Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}K` : `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Math.round(n * 100)}%`);
export const ago = (iso?: string) => {
  if (!iso) return "—";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

export function PageTitle({ title, sub, kicker, actions }: { title: string; sub?: ReactNode; kicker?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {kicker && <div className="font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-pw-cyan">{kicker}</div>}
        <h1 className="font-display text-[24px] font-semibold leading-tight tracking-tight sm:text-[28px]">{title}</h1>
        {sub && <p className="mt-1 max-w-3xl text-[13px] text-pw-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className, pad = true, id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean; id?: string }) {
  return (
    <section id={id} className={cx("rounded-xl border border-pw-line bg-pw-panel/80 backdrop-blur", className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-2 border-b border-pw-line px-4 py-2.5">
          <h2 className="font-display text-[13px] font-semibold uppercase tracking-[0.12em] text-pw-fg/90">{title}</h2>
          {action}
        </header>
      )}
      <div className={pad ? "p-4" : ""}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, sub, tone = "fg", hint }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "fg" | "emerald" | "violet" | "cyan" | "amber" | "red"; hint?: string }) {
  const c = { fg: "text-pw-fg", emerald: "text-pw-emerald", violet: "text-pw-violet-hi", cyan: "text-pw-cyan", amber: "text-pw-amber", red: "text-pw-red" }[tone];
  return (
    <div className="min-w-0 rounded-xl border border-pw-line bg-pw-panel px-3.5 py-3" title={hint}>
      <div className="truncate text-[11px] font-medium uppercase tracking-wider text-pw-muted">{label}</div>
      <div className={cx("mt-1 font-display text-[22px] font-semibold tabular-nums leading-tight", c)}>{value}</div>
      {sub && <div className="mt-0.5 truncate text-[11.5px] text-pw-muted">{sub}</div>}
    </div>
  );
}

const tones = {
  muted: "border-pw-line text-pw-muted",
  violet: "border-pw-violet/40 bg-pw-violet/10 text-pw-violet-hi",
  cyan: "border-pw-cyan/40 bg-pw-cyan/10 text-pw-cyan",
  emerald: "border-pw-emerald/40 bg-pw-emerald/10 text-pw-emerald",
  amber: "border-pw-amber/40 bg-pw-amber/10 text-pw-amber",
  red: "border-pw-red/40 bg-pw-red/10 text-pw-red",
};
export type PwTone = keyof typeof tones;
export function Tag({ children, tone = "muted", title }: { children: ReactNode; tone?: PwTone; title?: string }) {
  return <span title={title} className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-px text-[10.5px] font-semibold uppercase tracking-wide", tones[tone])}>{children}</span>;
}
export const SimTag = () => <Tag tone="amber" title="Generated in the demonstration environment without Grok — not real work">Simulated</Tag>;
export const ForecastTag = () => <Tag tone="cyan" title="Projection, not actual revenue">Forecast</Tag>;
export const EstimateTag = () => <Tag tone="muted" title="Estimate, not a verified figure">Estimate</Tag>;

export function Bar({ value, tone = "violet", className }: { value: number; tone?: "violet" | "cyan" | "emerald" | "amber" | "red"; className?: string }) {
  const c = { violet: "bg-pw-violet", cyan: "bg-pw-cyan", emerald: "bg-pw-emerald", amber: "bg-pw-amber", red: "bg-pw-red" }[tone];
  return (
    <div className={cx("h-1.5 overflow-hidden rounded-full bg-pw-panel2", className)}>
      <div className={cx("h-full rounded-full transition-[width] duration-700", c)} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-pw-line px-4 py-8 text-center">
      <div className="font-display text-[14px] font-semibold">{title}</div>
      {children && <div className="mx-auto mt-1 max-w-md text-[12.5px] text-pw-muted">{children}</div>}
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-pw-cyan hover:underline">{children}</Link>;
}

export const btn = {
  base: "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
  primary: "bg-pw-violet text-white hover:bg-pw-violet-hi",
  ghost: "border border-pw-line text-pw-fg hover:border-pw-violet/60 hover:bg-pw-panel2",
  danger: "bg-pw-red text-white hover:brightness-110",
  success: "bg-pw-emerald text-black hover:brightness-110",
};
export const input = "w-full rounded-lg border border-pw-line bg-pw-panel2 px-2.5 py-1.5 text-[13px] text-pw-fg outline-none placeholder:text-pw-muted/70 focus:border-pw-violet";
export const th = "px-3 py-2 text-left text-[10.5px] font-semibold uppercase tracking-wider text-pw-muted";
export const td = "px-3 py-2 align-top";
