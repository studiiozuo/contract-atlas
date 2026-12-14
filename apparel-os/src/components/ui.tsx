"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Loader2, X } from "lucide-react";
import { forwardRef, useState } from "react";
import { STATUS_LABEL, statusTone, type Tone } from "@/lib/format";

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "success" | "outline";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-accent text-accent-fg hover:opacity-90",
  secondary: "bg-surface-2 text-fg hover:bg-line",
  outline: "border border-line bg-surface text-fg hover:bg-surface-2",
  ghost: "text-fg hover:bg-surface-2",
  danger: "bg-bad text-white hover:bg-red-700",
  success: "bg-ok text-white hover:bg-green-700",
};
export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" | "icon"; loading?: boolean }>(function Button({ variant = "secondary", size = "md", loading, className, children, disabled, ...p }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-all duration-150 active:scale-[.98] disabled:pointer-events-none disabled:opacity-50",
        size === "sm" && "h-7 px-2.5 text-xs",
        size === "md" && "h-9 px-3.5 text-sm",
        size === "lg" && "h-11 px-5 text-[15px]",
        size === "icon" && "h-8 w-8",
        BTN[variant],
        className,
      )}
      {...p}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
});

const TONE: Record<Tone, string> = {
  green: "bg-green-50 text-green-700 ring-green-600/20 dark:bg-green-500/10 dark:text-green-400",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-400",
  blue: "bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-400",
  red: "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-400",
  gray: "bg-surface-2 text-muted ring-line",
};
export function Badge({ tone = "gray", children, className, dot }: { tone?: Tone; children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap", TONE[tone], className)}>
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", tone === "green" ? "bg-ok" : tone === "amber" ? "bg-warn" : tone === "blue" ? "bg-info" : tone === "red" ? "bg-bad" : "bg-muted")} />}
      {children}
    </span>
  );
}
export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge tone={statusTone(status)} dot className={className}>
      {STATUS_LABEL[status] ?? status.replace(/_/g, " ")}
    </Badge>
  );
}
export function DemoBadge() {
  return <Badge tone="amber">DEMO DATA</Badge>;
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-xl border border-line bg-surface", className)} {...p}>
      {children}
    </div>
  );
}
export function CardHeader({ title, sub, actions, className }: { title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 border-b border-line px-4 py-3", className)}>
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold">{title}</div>
        {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  );
}
export function PageHeader({ title, sub, actions, icon: Icon }: { title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          {Icon && <Icon className="h-5 w-5 text-muted" />}
          {title}
        </h1>
        {sub && <p className="mt-1 max-w-3xl text-sm text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
export function Stat({ label, value, sub, tone, href, icon: Icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: Tone; href?: string; icon?: React.ComponentType<{ className?: string }> }) {
  const inner = (
    <>
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{label}</span>
        {Icon && <Icon className="h-3.5 w-3.5" />}
      </div>
      <div className={cn("mt-1.5 text-2xl font-semibold tabular-nums tracking-tight", tone === "green" && "text-ok", tone === "red" && "text-bad", tone === "amber" && "text-warn")}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </>
  );
  return href ? (
    <a href={href} className="block rounded-xl border border-line bg-surface p-4 transition-colors hover:border-muted/40">
      {inner}
    </a>
  ) : (
    <div className="rounded-xl border border-line bg-surface p-4">{inner}</div>
  );
}

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none transition-colors placeholder:text-muted/70 focus:border-info";
export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(field, "h-9 py-0", className)} {...p} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(field, "min-h-20", className)} {...p} />;
});
export function Select({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(field, "h-9 py-0 pr-8", className)} {...p}>
      {children}
    </select>
  );
}
export function Field({ label, hint, children, className }: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}
export function Switch({ checked, onChange, label, sub, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: React.ReactNode; sub?: React.ReactNode; disabled?: boolean }) {
  return (
    <label className={cn("flex cursor-pointer items-start justify-between gap-4", disabled && "opacity-60")}>
      {label && (
        <span>
          <span className="block text-sm font-medium">{label}</span>
          {sub && <span className="block text-xs text-muted">{sub}</span>}
        </span>
      )}
      <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors", checked ? "bg-ok" : "bg-line")}>
        <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
      </button>
    </label>
  );
}
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-lg", className)} />;
}
export function Progress({ value, tone = "blue", className }: { value: number; tone?: Tone; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-2", className)}>
      <div className={cn("h-full rounded-full transition-all duration-300", tone === "green" ? "bg-ok" : tone === "amber" ? "bg-warn" : tone === "red" ? "bg-bad" : "bg-info")} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
export function Empty({ icon: Icon, title, sub, action }: { icon?: React.ComponentType<{ className?: string }>; title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-12 text-center">
      {Icon && <Icon className="mb-3 h-8 w-8 text-muted/60" />}
      <div className="font-medium">{title}</div>
      {sub && <div className="mt-1 max-w-md text-sm text-muted">{sub}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode; count?: number }[]; className?: string }) {
  return (
    <div className={cn("flex gap-1 overflow-x-auto rounded-lg bg-surface-2 p-1 scrollbar-thin", className)}>
      {items.map((i) => (
        <button key={i.value} onClick={() => onChange(i.value)} className={cn("flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors", value === i.value ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}>
          {i.label}
          {i.count !== undefined && <span className="rounded bg-line/70 px-1 text-[10px] tabular-nums">{i.count}</span>}
        </button>
      ))}
    </div>
  );
}
export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-line bg-surface-2 px-1 font-mono text-[10px] text-muted">{children}</kbd>;
}
export function Notice({ tone = "amber", title, children, className }: { tone?: Tone; title?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl px-4 py-3 text-sm ring-1 ring-inset", TONE[tone], className)}>
      {title && <div className="font-semibold">{title}</div>}
      {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
    </div>
  );
}

export function Modal({ open, onOpenChange, title, description, children, footer, wide }: { open: boolean; onOpenChange: (v: boolean) => void; title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <motion.div
                className={cn("fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl", wide ? "max-w-2xl" : "max-w-md")}
                initial={{ opacity: 0, scale: 0.97, y: "-48%", x: "-50%" }}
                animate={{ opacity: 1, scale: 1, y: "-50%", x: "-50%" }}
                exit={{ opacity: 0, scale: 0.97 }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
                    {description ? <Dialog.Description className="mt-1 text-sm text-muted">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{String(title)}</Dialog.Description>}
                  </div>
                  <Dialog.Close className="rounded-md p-1 text-muted hover:bg-surface-2" aria-label="Close">
                    <X className="h-4 w-4" />
                  </Dialog.Close>
                </div>
                {children && <div className="mt-4">{children}</div>}
                {footer && <div className="mt-5 flex justify-end gap-2">{footer}</div>}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

export function Drawer({ open, onOpenChange, title, children, width = "max-w-3xl" }: { open: boolean; onOpenChange: (v: boolean) => void; title: React.ReactNode; children: React.ReactNode; width?: string }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div className="fixed inset-0 z-40 bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <motion.div className={cn("fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-surface shadow-2xl", width)} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                  <Dialog.Title className="min-w-0 truncate text-sm font-semibold">{title}</Dialog.Title>
                  <Dialog.Description className="sr-only">Design preview</Dialog.Description>
                  <Dialog.Close className="rounded-md p-1 text-muted hover:bg-surface-2" aria-label="Close">
                    <X className="h-4 w-4" />
                  </Dialog.Close>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/** Confirmation dialog: destructive or consequential actions always pass through one of these. */
export function useConfirm() {
  const [state, setState] = useState<null | { title: string; body?: React.ReactNode; confirm: string; tone?: "danger" | "success" | "primary"; resolve: (v: boolean) => void }>(null);
  const ask = (o: { title: string; body?: React.ReactNode; confirm?: string; tone?: "danger" | "success" | "primary" }) => new Promise<boolean>((resolve) => setState({ confirm: "Confirm", ...o, resolve }));
  const node = (
    <Modal
      open={!!state}
      onOpenChange={(v) => {
        if (!v) {
          state?.resolve(false);
          setState(null);
        }
      }}
      title={state?.title ?? ""}
      description={state?.body}
      footer={
        <>
          <Button variant="outline" onClick={() => { state?.resolve(false); setState(null); }}>Cancel</Button>
          <Button autoFocus variant={state?.tone ?? "primary"} onClick={() => { state?.resolve(true); setState(null); }}>{state?.confirm}</Button>
        </>
      }
    />
  );
  return { ask, node };
}
