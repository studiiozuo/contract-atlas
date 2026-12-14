"use client";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, CircleHelp, Loader2, ShieldAlert, X, XOctagon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useEvents } from "@/lib/events";
import { STATUS, type Status } from "@/lib/theme";

export function Page({ title, subtitle, actions, children }: { title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1500px] px-6 py-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 max-w-3xl text-sm text-ink-2">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Card({ title, actions, children, className, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={clsx("rounded-xl border border-line bg-surface", className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 className="text-[13px] font-medium text-ink">{title}</h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={pad ? "p-4" : ""}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "good" | "warn" | "crit" | "radar" }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <div className="text-[11px] uppercase tracking-wider text-ink-2">{label}</div>
      <div className={clsx("tabular mt-1 font-semibold whitespace-nowrap", typeof value === "string" && value.length > 8 ? "text-xl" : "text-2xl", tone === "radar" && "text-radar")}>{value}</div>
      {hint && <div className="mt-0.5 text-[11px] leading-snug text-ink-3">{hint}</div>}
    </div>
  );
}

/** Status shape glyph: GREEN circle, YELLOW diamond, RED cross, GREY ring. Shape carries identity without colour. */
export function StatusGlyph({ status, size = 10 }: { status: string | null | undefined; size?: number }) {
  const st = (status || "GREY") as Status;
  const c = STATUS[st]?.color ?? STATUS.GREY.color;
  const h = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="status-glyph shrink-0" aria-hidden>
      {st === "GREEN" && <circle cx={h} cy={h} r={h - 0.5} fill={c} />}
      {st === "YELLOW" && <path d={`M${h} 0.5 L${size - 0.5} ${h} L${h} ${size - 0.5} L0.5 ${h}Z`} fill={c} />}
      {st === "RED" && <path d={`M1.5 1.5 L${size - 1.5} ${size - 1.5} M${size - 1.5} 1.5 L1.5 ${size - 1.5}`} stroke={c} strokeWidth={2.2} strokeLinecap="round" />}
      {(st === "GREY" || !STATUS[st]) && <circle cx={h} cy={h} r={h - 1.3} fill="none" stroke={c} strokeWidth={1.6} />}
    </svg>
  );
}

const STATUS_ICON = { GREEN: CheckCircle2, YELLOW: AlertTriangle, RED: XOctagon, GREY: CircleHelp } as const;

export function StatusBadge({ status, confidence, compact }: { status: string | null | undefined; confidence?: string | null; compact?: boolean }) {
  const st = ((status || "GREY") in STATUS ? status || "GREY" : "GREY") as Status;
  const Icon = STATUS_ICON[st];
  const meta = STATUS[st];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap"
      style={{ borderColor: meta.color + "66", color: "#efefef", background: meta.color + "1f" }}
      title={`${st}: ${meta.label}${confidence ? ` (${confidence} confidence)` : ""}`}
    >
      <Icon size={12} color={meta.color} aria-hidden />
      {st}
      {!compact && <span className="text-ink-2">· {meta.short}</span>}
      {confidence && !compact && <span className="text-ink-3">{confidence}</span>}
    </span>
  );
}

export function DemoTag() {
  return <span className="rounded border border-warn/60 bg-warn/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-warn">DEMO DATA</span>;
}

export function Tag({ children, tone }: { children: ReactNode; tone?: "radar" | "warn" | "muted" }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded px-1.5 py-0.5 text-[11px] whitespace-nowrap",
        tone === "radar" ? "bg-radar/10 text-radar" : tone === "warn" ? "bg-warn/10 text-warn" : "bg-surface-2 text-ink-2",
      )}
    >
      {children}
    </span>
  );
}

type BtnProps = {
  children: ReactNode;
  onClick?: () => Promise<unknown> | unknown;
  variant?: "primary" | "ghost" | "danger" | "outline";
  disabled?: boolean;
  title?: string;
  icon?: ReactNode;
  success?: string | ((r: unknown) => string);
  size?: "sm" | "md";
  className?: string;
  type?: "button" | "submit";
};

/** Button that awaits its action, shows a spinner, and reports errors from the API as toasts. */
export function Btn({ children, onClick, variant = "outline", disabled, title, icon, success, size = "md", className, type = "button" }: BtnProps) {
  const [busy, setBusy] = useState(false);
  const { toast } = useEvents();
  const run = async () => {
    if (!onClick || busy) return;
    setBusy(true);
    try {
      const r = await onClick();
      if (success) toast("ok", typeof success === "function" ? success(r) : success);
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type={type}
      title={title}
      disabled={disabled || busy}
      onClick={type === "button" ? run : undefined}
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45",
        size === "sm" ? "px-2 py-1 text-[12px]" : "px-3 py-1.5 text-[13px]",
        variant === "primary" && "border-radar/70 bg-radar/15 text-radar hover:bg-radar/25",
        variant === "outline" && "border-line-2 bg-surface-2 text-ink hover:border-ink-3",
        variant === "ghost" && "border-transparent text-ink-2 hover:bg-surface-2 hover:text-ink",
        variant === "danger" && "border-crit/60 bg-crit/10 text-[#ff9a9a] hover:bg-crit/20",
        className,
      )}
    >
      {busy ? <Loader2 size={14} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function Empty({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-sm text-ink-2">
      {icon}
      <div className="max-w-md">{children}</div>
    </div>
  );
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div className="mb-4 flex items-start gap-2 rounded-lg border border-crit/50 bg-crit/10 px-3 py-2 text-sm">
      <ShieldAlert size={16} className="mt-0.5 text-crit" />
      <span>{error}</span>
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-ink-2">
      <Loader2 size={16} className="animate-spin" /> Loading…
    </div>
  );
}

export function Disclaimer({ text }: { text?: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-warn/40 bg-warn/[0.07] px-3 py-2 text-[12px] leading-relaxed text-ink-2">
      <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warn" />
      <span>
        {text ||
          "Automated research, not a legal opinion. Copyright status is an evidence-based estimate; confirm with a qualified attorney before commercial use."}
      </span>
    </div>
  );
}

export function ScoreBar({ value, max = 100, provisional }: { value: number | null | undefined; max?: number; provisional?: boolean }) {
  if (value === null || value === undefined) return <span className="text-ink-3">—</span>;
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-radar" style={{ width: `${pct}%`, opacity: provisional ? 0.6 : 1 }} />
      </div>
      <span className="tabular text-[13px] font-medium">{value.toFixed(1)}</span>
      {provisional && <span className="text-[10px] text-warn" title="Provisional: some measured evidence is missing">prov.</span>}
    </div>
  );
}

export function StoryLink({ id, title, demo }: { id: number; title: string; demo?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Link href={`/story/${id}`} className="font-medium text-ink hover:text-radar hover:underline">
        {title}
      </Link>
      {demo && <DemoTag />}
    </span>
  );
}

export function Toasts() {
  const { toasts, dismiss } = useEvents();
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[380px] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={clsx(
            "pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px] shadow-xl backdrop-blur",
            t.kind === "error" ? "border-crit/60 bg-[#2a1416]/95" : t.kind === "ok" ? "border-radar/50 bg-[#10241a]/95" : "border-line-2 bg-surface/95",
          )}
        >
          {t.kind === "error" ? <XOctagon size={15} className="mt-0.5 shrink-0 text-crit" /> : <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-radar" />}
          <span className="flex-1 break-words">{t.text}</span>
          <button onClick={() => dismiss(t.id)} className="text-ink-3 hover:text-ink" aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[] }) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-surface p-0.5" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx("rounded-md px-2.5 py-1 text-[12px]", value === o.value ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[12px]">
      <span className="text-ink-2">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-ink-3">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "rounded-lg border border-line-2 bg-bg px-2.5 py-1.5 text-[13px] text-ink outline-none placeholder:text-ink-3 focus:border-radar/70";

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px] [&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2 [&_th]:border-b [&_th]:border-line-2 [&_th]:px-3 [&_th]:py-2 [&_th]:text-[11px] [&_th]:font-medium [&_th]:tracking-wider [&_th]:text-ink-2 [&_th]:uppercase [&_tr:hover_td]:bg-surface-2/60">
        {children}
      </table>
    </div>
  );
}

export function Pre({ children }: { children: ReactNode }) {
  return <pre className="max-h-96 overflow-auto rounded-lg border border-line bg-bg p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-2">{children}</pre>;
}

export function AgentDot({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    working: ["#3ddc84", "working"], queued: ["#338ced", "queued"], idle: ["#6f757c", "idle"], paused: ["#fbb315", "paused"], error: ["#dc3c3d", "error"],
  };
  const [c, l] = map[status] ?? ["#6f757c", status];
  return (
    <span className="flex items-center gap-1 text-[11px] text-ink-2">
      <span className={`h-1.5 w-1.5 rounded-full ${status === "working" ? "animate-pulse" : ""}`} style={{ background: c }} />
      {l}
    </span>
  );
}
