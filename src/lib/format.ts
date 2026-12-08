export const money = (n: number | undefined | null, compact = false) => {
  if (n === undefined || n === null || Number.isNaN(n)) return "—";
  if (compact && Math.abs(n) >= 1000) {
    // Hand-rolled so server (Node ICU) and browser ICU always produce identical text (no hydration mismatch).
    const a = Math.abs(n);
    const [div, suf] = a >= 1e12 ? [1e12, "T"] : a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : [1e3, "K"];
    const v = Math.round((a / div) * 10) / 10;
    return `${n < 0 ? "-" : ""}$${Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1)}${suf}`;
  }
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
};
export const pct = (n: number | null | undefined, d = 0) => (n === null || n === undefined || !Number.isFinite(n) ? "—" : `${(n * 100).toFixed(d)}%`);
export const date = (s?: string) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "—");
export const dateTime = (s?: string) => (s ? `${new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" })} UTC` : "—");
export const daysUntil = (s?: string) => (s ? Math.ceil((new Date(s).getTime() - Date.now()) / 86_400_000) : null);
export const ago = (s?: string) => {
  if (!s) return "never";
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
};
