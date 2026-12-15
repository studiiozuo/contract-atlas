import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

/** Only http(s) URLs become links; anything else (javascript:, data:) is shown as text. */
export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function ExtLink({ href, children, className }: { href: string | null | undefined; children?: React.ReactNode; className?: string }) {
  const safe = safeHref(href);
  if (!safe) return <span className={className}>{children ?? href}</span>;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer nofollow" className={cn("inline-flex max-w-full items-center gap-1 hover:underline", className)}>
      <span className="truncate">{children ?? safe.replace(/^https?:\/\/(www\.)?/, "")}</span>
      <ExternalLink aria-hidden className="size-3 shrink-0 opacity-60" />
    </a>
  );
}

/** Email text with {{placeholders}} highlighted; they are filled in at send time. */
export function WithPlaceholders({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\{\{\w+\}\})/g).map((part, i) =>
        /^\{\{\w+\}\}$/.test(part) ? (
          <mark key={i} className="rounded bg-signal-soft px-0.5 font-mono text-[0.85em] text-foreground">{part}</mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm break-words">{children ?? "—"}</dd>
    </div>
  );
}

export function Meter({ value, max, label, note }: { value: number; max: number; label: string; note?: string | null }) {
  const pct = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="tabular text-xs text-muted-foreground"><span className="font-semibold text-foreground">{value}</span> / {max}</span>
      </div>
      <div
        className="mt-1 h-2 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
      >
        <div className="h-full rounded-full bg-signal" style={{ width: `${pct}%` }} />
      </div>
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
