import { describe, expect, it } from "vitest";
import { breakdownProblems, statusForScore, SCORE_MAX } from "../src/scoring.js";
import { pitchWordCount, isFreeMailDomain } from "../src/types.js";

const full = (p: Partial<Record<keyof typeof SCORE_MAX, number>> = {}) =>
  Object.fromEntries(
    Object.entries(SCORE_MAX).map(([k, max]) => [k, { points: p[k as keyof typeof SCORE_MAX] ?? 0, max }]),
  ) as never;

describe("breakdownProblems", () => {
  it("accepts a consistent breakdown", () => {
    expect(breakdownProblems(70, full({ industryFit: 25, videoGap: 25, budgetSignals: 20 }))).toEqual([]);
  });
  it("flags a total that doesn't add up", () => {
    expect(breakdownProblems(80, full({ industryFit: 25 }))[0]).toMatch(/total 80 != sum/);
  });
  it("flags points over the maximum and wrong maxima", () => {
    const b = full({ contactFound: 15 });
    expect(breakdownProblems(15, b)).toContain("contactFound.points must be 0-10");
    const c = full(); (c as any).triggers.max = 30;
    expect(breakdownProblems(0, c)).toContain("triggers.max must be 20");
  });
  it("maxima add up to 100", () => {
    expect(Object.values(SCORE_MAX).reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe("statusForScore", () => {
  it("uses the threshold inclusively", () => {
    expect(statusForScore(60, 60)).toBe("qualified");
    expect(statusForScore(59, 60)).toBe("disqualified");
  });
});

describe("pitchWordCount", () => {
  it("counts only words before the sign-off, ignoring placeholders", () => {
    const body = "Hi Sam,\n\nOne two three {{portfolioUrl}} four.\n\n{{senderName}}, {{studioName}}\n{{postalAddress}}\nUnsubscribe: {{unsubscribeUrl}}";
    expect(pitchWordCount(body)).toBe(6);
  });
});

describe("isFreeMailDomain", () => {
  it("knows consumer providers", () => {
    expect(isFreeMailDomain("Gmail.com")).toBe(true);
    expect(isFreeMailDomain("acme.com")).toBe(false);
  });
});
