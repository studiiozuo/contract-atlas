import { describe, expect, it } from "vitest";
import { buildWidgetSummary } from "@/lib/widget";
import type { OppRow } from "@/lib/rows";

const now = new Date("2026-12-10T12:00:00Z");
const inDays = (d: number) => new Date(now.getTime() + d * 86_400_000).toISOString();

function row(p: Partial<OppRow>): OppRow {
  return {
    id: "x", title: "T", buyer: "B", buyerType: "federal", category: "General", verificationClass: "verified_open",
    status: "open", score: 70, tier: "B", confidence: 0.5, confidenceLabel: "", eligibility: "eligible", actionable: true,
    gates: [], revenue: 0, profit: null, peakWC: 0, capitalEfficiency: null, expectedValue: null, capabilityRatio: 0,
    competition: "unknown", discoveredAt: now.toISOString(), source: "sam", recommendation: "", quoteVerified: false, ...p,
  };
}

describe("buildWidgetSummary", () => {
  it("counts open records and skips sample, closed and past-deadline ones", () => {
    const s = buildWidgetSummary([
      row({ id: "a", deadline: inDays(3) }),
      row({ id: "b", isSample: true }),
      row({ id: "c", status: "closed" }),
      row({ id: "d", deadline: inDays(-1) }),
      row({ id: "e", verificationClass: "predicted", deadline: inDays(20) }),
    ], now);
    expect(s.openCount).toBe(2);
    expect(s.verifiedOpenCount).toBe(1);
    expect(s.dueThisWeek).toBe(1);
    expect(s.nextDeadline).toMatchObject({ daysLeft: 3 });
  });
  it("lists only actionable records, keeps order and links to the opportunity page", () => {
    const s = buildWidgetSummary([row({ id: "a", score: 91.4 }), row({ id: "b", actionable: false }), row({ id: "c/1" })], now, 5);
    expect(s.top.map((t) => t.id)).toEqual(["a", "c/1"]);
    expect(s.top[0].score).toBe(91);
    expect(s.top[1].path).toBe("/opportunities/c%2F1");
  });
  it("respects the limit", () => {
    const s = buildWidgetSummary([row({ id: "a" }), row({ id: "b" }), row({ id: "c" })], now, 2);
    expect(s.top).toHaveLength(2);
  });
});
