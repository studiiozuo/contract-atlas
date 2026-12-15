import { z } from "zod";
import type { ScoreBreakdown } from "./types.js";

export const SCORE_MAX = {
  industryFit: 25,
  videoGap: 25,
  budgetSignals: 20,
  triggers: 20,
  contactFound: 10,
} as const satisfies Record<keyof ScoreBreakdown, number>;

/** Problems with a breakdown: points out of range, wrong maxima, or a total that doesn't add up. */
export function breakdownProblems(total: number, b: ScoreBreakdown): string[] {
  const out: string[] = [];
  let sum = 0;
  for (const k of Object.keys(SCORE_MAX) as (keyof ScoreBreakdown)[]) {
    const c = b[k];
    if (c.max !== SCORE_MAX[k]) out.push(`${k}.max must be ${SCORE_MAX[k]}`);
    if (c.points < 0 || c.points > SCORE_MAX[k]) out.push(`${k}.points must be 0-${SCORE_MAX[k]}`);
    sum += c.points;
  }
  if (Math.round(sum) !== total) out.push(`total ${total} != sum of points ${sum}`);
  return out;
}

/** Status a lead moves to after scoring. */
export function statusForScore(total: number, minScore: number): "qualified" | "disqualified" {
  return total >= minScore ? "qualified" : "disqualified";
}

// ---------------------------------------------------------------------------
// Deterministic scoring. The Scorer agent gathers evidence (ScoreSignals);
// computeScore turns it into points, so equal evidence always gets equal scores.


export const INDUSTRY_FIT = ["core", "adjacent", "outside"] as const;
export const VIDEO_STATES = ["none", "amateur", "dated", "professional_live_action", "professional_animation"] as const;
export const BUDGET_SIGNALS = [
  "recent_funding", "team_50_plus", "multiple_locations", "marketing_team", "paid_ads",
  "enterprise_customers", "premium_pricing", "active_content_marketing",
] as const;
export const TRIGGER_TYPES = ["product_launch", "funding", "rebrand", "hiring_marketers", "expansion", "other"] as const;

export const ScoreSignals = z.object({
  industryFit: z.enum(INDUSTRY_FIT).describe("core = one of the ICP industries; adjacent = close cousin; outside = not a fit"),
  industryNote: z.string().max(300),
  videoState: z.enum(VIDEO_STATES).describe("Best video the company currently uses on its site or channels"),
  videoNote: z.string().max(300),
  budgetSignals: z.array(z.object({ signal: z.enum(BUDGET_SIGNALS), evidence: z.string().max(300) })).max(10),
  verySmallBusiness: z.boolean().describe("Solo founder, single small shop, or under ~10 people"),
  triggers: z.array(z.object({ type: z.enum(TRIGGER_TYPES), recent: z.boolean().describe("within ~6 months"), detail: z.string().max(300) })).max(10),
  summary: z.string().min(1).max(800).describe("Two or three sentences: why this lead is or isn't a fit"),
});
export type ScoreSignals = z.infer<typeof ScoreSignals>;

export interface ContactEvidence {
  email: string | null;
  emailConfidence: number | null;
}

const INDUSTRY_POINTS = { core: 25, adjacent: 14, outside: 3 } as const;
const VIDEO_POINTS = { none: 25, amateur: 20, dated: 15, professional_live_action: 8, professional_animation: 2 } as const;
const BUDGET_POINTS_EACH = 5;
const SMALL_BUSINESS_BUDGET_CAP = 4;
const TRIGGER_POINTS = { product_launch: 10, funding: 10, rebrand: 10, hiring_marketers: 7, expansion: 7, other: 3 } as const;

export function contactPoints(c: ContactEvidence | null): number {
  if (!c?.email) return 0;
  if (c.emailConfidence == null) return 6;
  if (c.emailConfidence >= 80) return 10;
  if (c.emailConfidence >= 50) return 7;
  return 4;
}

/** Turn evidence into a 0-100 score and breakdown. Pure; covered by tests. */
export function computeScore(s: ScoreSignals, contact: ContactEvidence | null): { total: number; breakdown: ScoreBreakdown } {
  const budgetKinds = new Set(s.budgetSignals.map((b) => b.signal));
  let budget = Math.min(SCORE_MAX.budgetSignals, budgetKinds.size * BUDGET_POINTS_EACH);
  if (s.verySmallBusiness) budget = Math.min(budget, SMALL_BUSINESS_BUDGET_CAP);

  // Each trigger type counts once; stale triggers count for a third.
  const best = new Map<string, number>();
  for (const t of s.triggers) {
    const pts = t.recent ? TRIGGER_POINTS[t.type] : Math.round(TRIGGER_POINTS[t.type] / 3);
    best.set(t.type, Math.max(best.get(t.type) ?? 0, pts));
  }
  const triggers = Math.min(SCORE_MAX.triggers, [...best.values()].reduce((a, b) => a + b, 0));

  const breakdown: ScoreBreakdown = {
    industryFit: { points: INDUSTRY_POINTS[s.industryFit], max: SCORE_MAX.industryFit, note: s.industryNote },
    videoGap: { points: VIDEO_POINTS[s.videoState], max: SCORE_MAX.videoGap, note: s.videoNote },
    budgetSignals: {
      points: budget, max: SCORE_MAX.budgetSignals,
      note: [...budgetKinds].join(", ") + (s.verySmallBusiness ? " (capped: very small business)" : "") || "none found",
    },
    triggers: {
      points: triggers, max: SCORE_MAX.triggers,
      note: s.triggers.map((t) => `${t.type}${t.recent ? "" : " (old)"}`).join(", ") || "none found",
    },
    contactFound: {
      points: contactPoints(contact), max: SCORE_MAX.contactFound,
      note: contact?.email ? `${contact.email}${contact.emailConfidence != null ? ` (${contact.emailConfidence}%)` : ""}` : "no email found",
    },
  };
  const total = Object.values(breakdown).reduce((a, c) => a + c.points, 0);
  return { total, breakdown };
}
