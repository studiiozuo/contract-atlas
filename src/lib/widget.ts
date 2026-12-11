// Compact summary for the iPhone home-screen widget (see scripts/scriptable-widget.js).
// Pure function so it can be tested without the database.
import type { OppRow } from "./rows";

export interface WidgetItem {
  id: string;
  title: string;
  buyer: string;
  score: number;
  tier: string;
  deadline?: string;
  daysLeft?: number;
  verified: boolean;
  path: string;
}

export interface WidgetSummary {
  generatedAt: string;
  openCount: number;
  verifiedOpenCount: number;
  dueThisWeek: number;
  nextDeadline?: { title: string; deadline: string; daysLeft: number };
  top: WidgetItem[];
}

const DAY = 86_400_000;

function daysUntil(iso: string | undefined, now: Date): number | undefined {
  if (!iso) return undefined;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return undefined;
  return Math.ceil((t - now.getTime()) / DAY);
}

/** Rows must already be sorted best-first (listScored does this). Sample records are left out, as in every real metric. */
export function buildWidgetSummary(rows: OppRow[], now = new Date(), limit = 5): WidgetSummary {
  const open = rows.filter((r) => {
    if (r.isSample || r.status !== "open") return false;
    const d = daysUntil(r.deadline, now);
    return d === undefined || d >= 0;
  });
  const withDeadline = open
    .map((r) => ({ r, d: daysUntil(r.deadline, now) }))
    .filter((x): x is { r: OppRow; d: number } => x.d !== undefined)
    .sort((a, b) => a.d - b.d);
  const next = withDeadline[0];
  const top = open
    .filter((r) => r.actionable)
    .slice(0, limit)
    .map((r) => ({
      id: r.id,
      title: r.title,
      buyer: r.buyer,
      score: Math.round(r.score),
      tier: r.tier,
      deadline: r.deadline,
      daysLeft: daysUntil(r.deadline, now),
      verified: r.verificationClass === "verified_open",
      path: `/opportunities/${encodeURIComponent(r.id)}`,
    }));
  return {
    generatedAt: now.toISOString(),
    openCount: open.length,
    verifiedOpenCount: open.filter((r) => r.verificationClass === "verified_open").length,
    dueThisWeek: withDeadline.filter((x) => x.d <= 7).length,
    nextDeadline: next && next.r.deadline ? { title: next.r.title, deadline: next.r.deadline, daysLeft: next.d } : undefined,
    top,
  };
}
