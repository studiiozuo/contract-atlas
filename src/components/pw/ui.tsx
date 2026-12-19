// PixelSpun UI kit (shadcn/ui-style primitives built on PixelSpun OS tokens; no runtime dependency).
// New code should prefer the OS components in src/components/os (GlassCard, MetricCard, …).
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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {kicker && <div className="os-label">{kicker}</div>}
        <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-[-0.025em] sm:text-[30px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-pw-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className, pad = true, id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean; id?: string }) {
  return (
    <section id={id} className={cx("os-glass rounded-[24px]", className)}>
      {(title || action) && (
        <header className="flex min-h-12 items-center justify-between gap-2 px-5 pt-4 pb-1">
          <h2 className="text-[14px] font-medium tracking-[-0.01em] text-pw-fg">{title}</h2>
          {action}
        </header>
      )}
      <div className={pad ? "p-5 pt-3" : "pb-2"}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, sub, tone = "fg", hint }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "fg" | "emerald" | "violet" | "cyan" | "amber" | "red"; hint?: string }) {
  const c = { fg: "text-pw-fg", emerald: "text-pw-emerald", violet: "text-pw-violet-hi", cyan: "text-pw-cyan", amber: "text-pw-amber", red: "text-pw-red" }[tone];
  return (
    <div className="os-glass os-lift min-w-0 rounded-[20px] px-4 py-3.5" title={hint}>
      <div className="os-label truncate">{label}</div>
      <div className={cx("os-metric mt-1.5 text-[26px] leading-none", c)}>{value}</div>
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
  return <span title={title} className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-px text-[10.5px] font-medium uppercase tracking-[0.06em]", tones[tone])}>{children}</span>;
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
    <div className="rounded-[20px] border border-dashed border-pw-line px-4 py-10 text-center">
      <div className="text-[15px] font-medium">{title}</div>
      {children && <div className="mx-auto mt-1 max-w-md text-[12.5px] text-pw-muted">{children}</div>}
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-pw-cyan hover:underline">{children}</Link>;
}

export const btn = {
  base: "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[13px] font-medium transition duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11",
  primary: "bg-gradient-to-b from-pw-violet-hi to-pw-violet text-pw-ink shadow-[0_1px_0_rgb(255_255_255/0.35)_inset,0_6px_16px_-6px_rgb(165_180_252/0.5)] hover:brightness-105",
  ghost: "border border-pw-line bg-white/[0.02] text-pw-fg hover:border-pw-violet/50 hover:bg-white/[0.05]",
  danger: "bg-pw-red text-pw-ink hover:brightness-110",
  success: "bg-pw-emerald text-black hover:brightness-110",
};
export const input = "w-full rounded-xl border border-pw-line bg-pw-bg/60 px-3 py-2 text-[13.5px] text-pw-fg outline-none transition placeholder:text-pw-muted/70 focus:border-pw-violet/70 focus:ring-2 focus:ring-pw-violet/20 pointer-coarse:text-[16px]";
export const th = "px-3 py-2.5 text-left text-[11px] font-medium uppercase tracking-[0.06em] text-pw-muted";
export const td = "px-3 py-2 align-top";
