// MetricCard — a KPI tile with large tabular numerals, an animated counter and an optional status tone.
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/pw/ui";
import { AnimatedNumber, type NumberFormat } from "./animated-number";

export type Tone = "default" | "accent" | "success" | "warning" | "danger" | "info";
const TONE: Record<Tone, string> = { default: "text-os-text", accent: "text-os-accent", success: "text-os-success", warning: "text-os-warning", danger: "text-os-danger", info: "text-os-info" };

export interface MetricCardProps {
  label: string;
  /** Numeric value (animated) or null for "no data" (renders an em dash — never a made-up number). */
  value: number | null;
  format?: NumberFormat;
  /** Rendered instead of the animated number, e.g. "L3". */
  display?: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
  href?: string;
  badge?: ReactNode;
  size?: "md" | "lg";
  className?: string;
}

export function MetricCard({ label, value, format = "int", display, sub, tone = "default", icon, href, badge, size = "md", className }: MetricCardProps) {
  const body = (
    <div className={cx("flex h-full min-w-0 flex-col", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="os-label flex min-w-0 items-center gap-2 truncate">
          {icon && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg border border-white/[0.06] bg-white/[0.03] text-os-text2">{icon}</span>}
          <span className="truncate">{label}</span>
        </span>
        {badge}
      </div>
      <div className={cx("os-metric mt-auto pt-4 leading-none", size === "lg" ? "text-[40px] sm:text-[44px]" : "text-[24px] sm:text-[34px]", TONE[tone])}>
        {display ?? (value === null ? <span className="text-os-text2">—</span> : <AnimatedNumber value={value} format={format} />)}
      </div>
      {sub && <div className="mt-2 line-clamp-2 text-[12px] text-os-text2 sm:truncate sm:text-[12.5px]">{sub}</div>}
    </div>
  );
  return href ? <Link href={href} className="block h-full rounded-[18px] outline-offset-4">{body}</Link> : body;
}
