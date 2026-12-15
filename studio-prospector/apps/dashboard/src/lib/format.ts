const DAY = 86_400_000;

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function fmtAgo(d: Date | string | null | undefined, now = Date.now()): string {
  if (!d) return "—";
  const ms = now - new Date(d).getTime();
  if (ms < 60_000) return "just now";
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  if (ms < DAY) return `${Math.floor(ms / 3_600_000)}h ago`;
  if (ms < 30 * DAY) return `${Math.floor(ms / DAY)}d ago`;
  return fmtDate(d);
}

export function fmtUsd(n: number): string {
  return n < 0.1 && n > 0 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`;
}

export function fmtInt(n: number): string {
  return n.toLocaleString("en-US");
}

export function fmtPct(n: number | null): string {
  return n === null || !Number.isFinite(n) ? "—" : `${Math.round(n * 100)}%`;
}

export function fmtDuration(start: Date, end: Date | null): string {
  if (!end) return "—";
  const s = Math.round((end.getTime() - start.getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}
