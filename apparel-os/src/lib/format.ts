export const usd = (n: number, digits = 2) => (Number.isFinite(n) ? n : 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
export const num = (n: number, digits = 0) => (Number.isFinite(n) ? n : 0).toLocaleString("en-US", { maximumFractionDigits: digits });
export const pct = (n: number, digits = 1) => `${(Number.isFinite(n) ? n : 0).toFixed(digits)}%`;
export function ago(iso?: string) {
  if (!iso) return "—";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 0) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
export const dateShort = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");
export const dayKey = (d: Date | string = new Date()) => new Date(d).toISOString().slice(0, 10);
export const STATUS_LABEL: Record<string, string> = {
  queued: "Queued", generating: "Generating", processing: "Processing", quality_review: "Quality Review", pending_approval: "Pending Approval",
  revision_requested: "Revision Requested", approved: "Approved", rejected: "Rejected", supplier_mapping: "Supplier Mapping",
  ready_to_publish: "Ready to Publish", publishing: "Publishing", published: "Published", failed: "Failed",
};
export type Tone = "green" | "amber" | "blue" | "red" | "gray";
export function statusTone(s: string): Tone {
  if (["approved", "published", "live", "verified", "done", "succeeded", "shipped", "delivered", "clear", "ready_to_publish", "resolved", "sent"].includes(s)) return "green";
  if (["pending_approval", "revision_requested", "quality_review", "review", "pending", "assisted_setup", "channel_draft", "drafted", "supplier_mapping", "paused", "escalated", "new"].includes(s)) return "amber";
  if (["generating", "processing", "publishing", "running", "queued", "in_production", "validating", "rendering", "paid"].includes(s)) return "blue";
  if (["failed", "rejected", "flagged", "error", "exception", "refunded", "cancelled"].includes(s)) return "red";
  return "gray";
}
