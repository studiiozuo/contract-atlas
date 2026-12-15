import { describe, expect, it } from "vitest";
import { breakdownProblems, computeScore, contactPoints, type ScoreSignals } from "../src/scoring.js";

const base: ScoreSignals = {
  industryFit: "core", industryNote: "B2B SaaS",
  videoState: "none", videoNote: "no video",
  budgetSignals: [], verySmallBusiness: false, triggers: [], summary: "x",
};
const goodContact = { email: "marketing@acme.com", emailConfidence: 92 };

describe("computeScore", () => {
  it("gives a perfect lead 100", () => {
    const { total } = computeScore({
      ...base,
      budgetSignals: [
        { signal: "recent_funding", evidence: "" }, { signal: "team_50_plus", evidence: "" },
        { signal: "marketing_team", evidence: "" }, { signal: "paid_ads", evidence: "" },
      ],
      triggers: [{ type: "funding", recent: true, detail: "" }, { type: "product_launch", recent: true, detail: "" }],
    }, goodContact);
    expect(total).toBe(100);
  });

  it("always produces a breakdown that passes save_score's consistency check", () => {
    for (const industryFit of ["core", "adjacent", "outside"] as const)
      for (const videoState of ["none", "amateur", "dated", "professional_live_action", "professional_animation"] as const) {
        const { total, breakdown } = computeScore({ ...base, industryFit, videoState }, null);
        expect(breakdownProblems(total, breakdown)).toEqual([]);
      }
  });

  it("ranks video gaps: none > amateur > dated > live action > animation", () => {
    const pts = (["none", "amateur", "dated", "professional_live_action", "professional_animation"] as const)
      .map((videoState) => computeScore({ ...base, videoState }, null).breakdown.videoGap.points);
    expect(pts).toEqual([...pts].sort((a, b) => b - a));
    expect(pts[0]).toBe(25);
  });

  it("counts each budget signal once, 5 points each, capped at 20", () => {
    const s = (n: number) => computeScore({ ...base, budgetSignals: Array.from({ length: n }, () => ({ signal: "paid_ads" as const, evidence: "" })) }, null);
    expect(s(3).breakdown.budgetSignals.points).toBe(5);
    const many = computeScore({
      ...base,
      budgetSignals: (["recent_funding", "team_50_plus", "multiple_locations", "marketing_team", "paid_ads", "premium_pricing"] as const)
        .map((signal) => ({ signal, evidence: "" })),
    }, null);
    expect(many.breakdown.budgetSignals.points).toBe(20);
  });

  it("caps budget for very small businesses", () => {
    const r = computeScore({ ...base, verySmallBusiness: true, budgetSignals: [{ signal: "paid_ads", evidence: "" }, { signal: "premium_pricing", evidence: "" }] }, null);
    expect(r.breakdown.budgetSignals.points).toBe(4);
    expect(r.breakdown.budgetSignals.note).toMatch(/capped/);
  });

  it("weights recent triggers fully and old ones at a third, one per type, capped at 20", () => {
    const t = (triggers: ScoreSignals["triggers"]) => computeScore({ ...base, triggers }, null).breakdown.triggers.points;
    expect(t([{ type: "funding", recent: true, detail: "" }])).toBe(10);
    expect(t([{ type: "funding", recent: false, detail: "" }])).toBe(3);
    expect(t([{ type: "funding", recent: true, detail: "" }, { type: "funding", recent: true, detail: "" }])).toBe(10);
    expect(t([
      { type: "funding", recent: true, detail: "" }, { type: "rebrand", recent: true, detail: "" },
      { type: "hiring_marketers", recent: true, detail: "" },
    ])).toBe(20);
  });

  it("scores the seeded bakery below the 60 threshold", () => {
    const { total } = computeScore({
      ...base, industryFit: "outside", videoState: "none", verySmallBusiness: true,
      budgetSignals: [{ signal: "premium_pricing", evidence: "" }],
    }, { email: "hello@bakery.com", emailConfidence: null });
    expect(total).toBeLessThan(60);
  });
});

describe("contactPoints", () => {
  it("rewards confident emails", () => {
    expect(contactPoints(null)).toBe(0);
    expect(contactPoints({ email: null, emailConfidence: null })).toBe(0);
    expect(contactPoints({ email: "a@b.com", emailConfidence: null })).toBe(6);
    expect(contactPoints({ email: "a@b.com", emailConfidence: 30 })).toBe(4);
    expect(contactPoints({ email: "a@b.com", emailConfidence: 60 })).toBe(7);
    expect(contactPoints({ email: "a@b.com", emailConfidence: 80 })).toBe(10);
  });
});
