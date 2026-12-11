// Shadcn-style primitives (owned in-repo, Tailwind v4 + design tokens).
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

type Variant = "primary" | "secondary" | "ghost" | "danger" | "warn";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-bg hover:bg-accent/90 font-semibold",
  secondary: "bg-panel border border-line text-fg hover:border-accent-2/60",
  ghost: "text-muted hover:text-fg hover:bg-panel",
  danger: "bg-err/15 border border-err/50 text-err hover:bg-err/25 font-semibold",
  warn: "bg-warn/15 border border-warn/50 text-warn hover:bg-warn/25",
};
export function Button({ variant = "secondary", size = "md", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return <button {...p} className={cn("inline-flex items-center justify-center gap-1.5 rounded-lg transition disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap", size === "sm" ? "h-8 px-2.5 text-xs" : "h-10 px-4 text-sm", variants[variant], className)} />;
}
export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cn("rounded-xl border border-line bg-panel", className)} />;
}
export function CardHeader({ title, action, sub }: { title: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line/70 px-4 py-3">
      <div>
        <h3 className="text-sm font-semibold tracking-wide text-fg">{title}</h3>
        {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
const tones = {
  green: "bg-accent/12 text-accent border-accent/30",
  blue: "bg-accent-2/12 text-accent-2 border-accent-2/30",
  yellow: "bg-warn/12 text-warn border-warn/30",
  red: "bg-err/12 text-err border-err/30",
  gray: "bg-line/40 text-muted border-line",
  violet: "bg-violet-400/12 text-violet-300 border-violet-400/30",
};
export type Tone = keyof typeof tones;
export function Badge({ tone = "gray", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider", tones[tone], className)}>{children}</span>;
}
export function statusTone(s: string): Tone {
  if (/^(ACTIVE|APPROVED|CONNECTED|succeeded|approved|paid|published|COMPLETED|pass|ready_to_publish|authorized)$/i.test(s)) return "green";
  if (/^(REJECTED|EXPIRED|FAILED|ERROR|dead_letter|rejected|fail|invalid|failed|BUDGET_EXHAUSTED)$/i.test(s)) return "red";
  if (/(WAIT|REVIEW|PAUSED|BLOCKED|ACTION_REQUIRED|blocked|pending|review|warn|awaiting|needs)/i.test(s)) return "yellow";
  if (/^(UNSUPPORTED|NOT_CONNECTED|IDLE|cancelled|draft|DISCOVERED)$/i.test(s)) return "gray";
  return "blue";
}
export function Stat({ label, value, sub, tone, className }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "accent" | "warn" | "err" | "blue"; className?: string }) {
  const c = tone === "accent" ? "text-accent" : tone === "warn" ? "text-warn" : tone === "err" ? "text-err" : tone === "blue" ? "text-accent-2" : "text-fg";
  return (
    <Card className={cn("p-3.5", className)}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className={cn("num mt-1.5 text-xl font-semibold sm:text-2xl", c)}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted">{sub}</div>}
    </Card>
  );
}
const field = "w-full rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm text-fg placeholder:text-muted/60 focus:border-accent-2 focus:outline-none";
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn(field, "h-10", className)} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cn(field, className)} />;
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn(field, "h-10", className)} />;
export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted/80">{hint}</span>}
    </label>
  );
}
export function PageHeader({ n, title, sub, action }: { n?: string; title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {n && <div className="num text-[11px] text-accent">{n}</div>}
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 max-w-2xl text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line p-8 text-center">
      <div className="font-display text-base font-semibold">{title}</div>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}
export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full text-left text-sm">
        <thead className="text-[10px] uppercase tracking-wider text-muted">
          <tr>{head.map((h, i) => <th key={i} className="border-b border-line px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="[&_td]:border-b [&_td]:border-line/50 [&_td]:px-3 [&_td]:py-2">{children}</tbody>
      </table>
    </div>
  );
}
export function Label({ kind }: { kind: "prediction" | "verified" | "estimate" | "received" | "demo" }) {
  const t: Record<string, Tone> = { prediction: "violet", estimate: "violet", verified: "green", received: "green", demo: "yellow" };
  return <Badge tone={t[kind]}>{kind}</Badge>;
}
