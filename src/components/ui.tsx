import Link from "next/link";
import type { ReactNode } from "react";
import { clsx } from "clsx";
import type { Tier } from "@/lib/engine/scoring";
import type { VerificationClass } from "@/lib/types";

/** clsx, plus: when several width utilities (w-*) are present the last one wins, so callers can override inputCls's w-full. */
export function cn(...a: (string | false | null | undefined)[]) {
  const parts = clsx(a).split(" ");
  const lastW = parts.findLastIndex((p) => /^w-/.test(p));
  return parts.filter((p, i) => !/^w-/.test(p) || i === lastW).join(" ");
}

export function Card({ title, action, children, className, href, dense }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; href?: string; dense?: boolean }) {
  return (
    <section className={cn("rounded-lg border border-line bg-panel", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="text-[15px] font-semibold">{href ? <Link href={href} className="hover:text-accent">{title} <span className="text-[13px] font-normal text-accent">→</span></Link> : title}</h2>
          {action}
        </div>
      )}
      <div className={dense ? "" : "p-4"}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone, title }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "pos" | "warn" | "neg" | "accent"; title?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-panel px-4 py-3" title={title}>
      <div className="text-[12.5px] font-medium text-muted">{label}</div>
      <div className={cn("num mt-1 text-[26px] font-semibold leading-tight", tone === "pos" && "text-pos", tone === "warn" && "text-warn", tone === "neg" && "text-neg", tone === "accent" && "text-accent")}>{value}</div>
      {sub && <div className="mt-1 text-[12px] leading-snug text-muted">{sub}</div>}
    </div>
  );
}

const toneCls = {
  neutral: "border-line text-muted",
  accent: "border-accent/40 text-accent bg-accent/10",
  pos: "border-pos/40 text-pos bg-pos/10",
  warn: "border-warn/40 text-warn bg-warn/10",
  neg: "border-neg/40 text-neg bg-neg/10",
};
export type Tone = keyof typeof toneCls;
export function Badge({ children, tone = "neutral", title }: { children: ReactNode; tone?: Tone; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center whitespace-nowrap rounded border px-1.5 py-px text-[10.5px] font-medium", toneCls[tone])}>
      {children}
    </span>
  );
}

export function TierBadge({ tier, score }: { tier: Tier; score?: number }) {
  const tone: Tone = tier === "S" || tier === "A" ? "pos" : tier === "B" ? "accent" : tier === "C" ? "warn" : "neg";
  return (
    <Badge tone={tone}>
      <span className="num">{score !== undefined ? `${Math.round(score)} · ` : ""}{tier}</span>
    </Badge>
  );
}

export const CLASS_LABEL: Record<VerificationClass, string> = {
  verified_open: "Verified open",
  supplier_registration: "Supplier program",
  prospect_lead: "Unverified lead",
  predicted: "Prediction",
};
export function ClassBadge({ value, sample }: { value: VerificationClass; sample?: boolean }) {
  if (sample) return <Badge tone="warn" title={`Fictional sample record (would be: ${CLASS_LABEL[value]})`}>Sample — unverified</Badge>;
  const tone: Tone = value === "verified_open" ? "pos" : value === "predicted" ? "accent" : "warn";
  return <Badge tone={tone}>{CLASS_LABEL[value]}</Badge>;
}

export function EligBadge({ value }: { value: string }) {
  const tone: Tone = value === "eligible" ? "pos" : value === "ineligible" ? "neg" : "warn";
  return <Badge tone={tone}>{value.replace("_", " ")}</Badge>;
}

export function Btn({ children, onClick, variant = "default", disabled, type = "button", title, className }: { children: ReactNode; onClick?: () => void; variant?: "default" | "primary" | "danger" | "ghost"; disabled?: boolean; type?: "button" | "submit"; title?: string; className?: string }) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3 py-1.5 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        variant === "default" && "border-line bg-panel-2 hover:border-accent/60",
        variant === "primary" && "border-accent bg-accent text-white hover:brightness-110",
        variant === "danger" && "border-neg/50 text-neg hover:bg-neg/10",
        variant === "ghost" && "border-transparent text-muted hover:text-fg",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight md:text-[30px]">{title}</h1>
        {sub && <p className="mt-1 max-w-3xl text-[14px] leading-relaxed text-muted">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded border border-dashed border-line px-3 py-6 text-center text-xs text-muted">{children}</div>;
}

export function SampleBanner({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="mb-3 rounded border border-warn/40 bg-warn/10 px-3 py-1.5 text-xs text-warn">
      Sample records are loaded for demonstration. They are labelled [SAMPLE], capped at Low confidence and excluded from verified KPIs. Remove them in Settings.
    </div>
  );
}

// 16px text on phones stops iOS Safari from zooming in when a field is tapped.
export const inputCls = "w-full rounded-md border border-line bg-panel-2 px-2.5 py-1.5 text-base outline-none focus:border-accent sm:text-[13px]";
