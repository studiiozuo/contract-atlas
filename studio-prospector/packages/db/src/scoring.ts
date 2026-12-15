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
