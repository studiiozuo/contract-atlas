import { describe, expect, it } from "vitest";
import { buildFinancialModel, buildScenarios, defaultFinancialInputs } from "@/lib/engine/financial";
import { scoreOpportunity, tierFor, normalizeWeights } from "@/lib/engine/scoring";
import { money } from "@/lib/format";

describe("format", () => {
  it("compact money is deterministic", () => {
    expect(money(38000, true)).toBe("$38K");
    expect(money(1_250_000, true)).toBe("$1.3M");
    expect(money(-2_400, true)).toBe("-$2.4K");
    expect(money(999, true)).toBe("$999");
  });
});
import { evaluateRequirement } from "@/lib/engine/eligibility";
import { cronMatches } from "@/lib/cron";
import { screenRestricted } from "@/lib/sources/restricted";
import type { CompanyProfile, Opportunity } from "@/lib/types";

const profile: CompanyProfile = {
  id: "p", name: "Test Co", entityType: "LLC", location: "Austin, TX", industries: ["Apparel manufacturing", "Promotional products"],
  naicsCodes: ["315250", "541511"], productsServices: "embroidered apparel, polo shirts, uniforms", capabilities: ["embroidery", "screen printing"],
  availableCash: 100000, maxWorkingCapital: 60000, employees: 3, supplierRelationships: [], serviceArea: ["NATIONWIDE"],
  designations: [{ name: "SBA", verified: true }], certifications: [], samRegistered: { name: "SAM", verified: true }, uei: "ABC123",
  insurance: { generalLiability: 1_000_000, professionalLiability: 0, verified: true }, bondingCapacity: 0, pastPerformance: [],
  productionCapacity: "", preferences: { minContractValue: 0, maxContractValue: 1e9, preferredBuyerTypes: [], excludeKeywords: [] }, updatedAt: "",
};

function opp(p: Partial<Opportunity> = {}): Opportunity {
  return {
    id: "o", title: "Embroidered polo shirts", buyer: "Army", buyerType: "defense", category: "Uniforms and apparel", naics: "315250",
    noticeType: "solicitation", verificationClass: "verified_open", status: "open", description: "Supply polo shirts with embroidery",
    source: "sam.gov", sourceUrl: "https://sam.gov/opp/x/view", discoveredAt: "", discoveredBy: "t", lastVerifiedAt: new Date().toISOString(),
    deadline: new Date(Date.now() + 30 * 86400000).toISOString(),
    financial: defaultFinancialInputs({ units: 1000, unitPrice: 30, unitCost: 18, laborCost: 1000, transportCost: 500, awardProbability: 0.2, awardProbabilityBasis: "test" }),
    signals: { competition: "medium", hasVerifiedSupplier: true }, requirements: [], documents: [], tasks: [], audit: [], ...p,
  };
}

describe("financial engine", () => {
  it("computes profit, working capital and expected value", () => {
    const m = buildFinancialModel(opp().financial);
    expect(m.revenue).toBe(30000);
    expect(m.materialCost).toBe(18000);
    expect(m.grossProfit).toBe(30000 - 18000 - 1000 - 500);
    expect(m.peakWorkingCapital).toBeGreaterThan(0);
    expect(m.contributionProfit).toBeLessThan(m.grossProfit);
    expect(m.expectedValue).toBeCloseTo(m.contributionProfit * 0.2 - 1500, 5);
    expect(m.flags.some((f) => f.includes("supplier quotation"))).toBe(true);
    // cash flow nets out to contribution profit
    expect(m.cashFlow.at(-1)!.cumulative).toBeCloseTo(m.contributionProfit + m.insuranceCost * 0 /* fixed already included */ - 0, 0);
  });
  it("haircuts contract ceilings instead of treating them as revenue", () => {
    const m = buildFinancialModel(defaultFinancialInputs(), { amount: 1_000_000, basis: "ceiling" });
    expect(m.revenue).toBe(350000);
  });
  it("conservative scenario is worse than optimistic", () => {
    const s = buildScenarios(opp().financial);
    expect(s.conservative.contributionProfit).toBeLessThan(s.base.contributionProfit);
    expect(s.optimistic.contributionProfit).toBeGreaterThan(s.base.contributionProfit);
    expect(s.conservative.peakWorkingCapital).toBeGreaterThanOrEqual(s.base.peakWorkingCapital);
  });
});

describe("scoring engine", () => {
  it("scores within 0..100 and components sum to total", () => {
    const r = scoreOpportunity(opp(), profile);
    expect(r.total).toBeGreaterThan(0);
    expect(r.total).toBeLessThanOrEqual(100);
    expect(r.components.reduce((a, c) => a + c.points, 0)).toBeCloseTo(r.total, 0);
    expect(r.components.map((c) => c.max).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 5);
  });
  it("blocks set-aside mismatches and never recommends pursuing ineligible work", () => {
    const r = scoreOpportunity(opp({ setAside: "SDVOSBC" }), profile);
    expect(r.eligibility).toBe("ineligible");
    expect(r.actionable).toBe(false);
    expect(r.recommendation.startsWith("Do not pursue")).toBe(true);
  });
  it("gates closed, past-deadline, restricted and over-capacity opportunities", () => {
    expect(scoreOpportunity(opp({ status: "closed" }), profile).gates.some((g) => g.code === "closed")).toBe(true);
    expect(scoreOpportunity(opp({ deadline: new Date(Date.now() - 86400000).toISOString() }), profile).actionable).toBe(false);
    expect(scoreOpportunity(opp({ signals: { competition: "low", restricted: true } }), profile).actionable).toBe(false);
    const big = opp({ financial: defaultFinancialInputs({ units: 100000, unitPrice: 30, unitCost: 18, awardProbability: 0.2 }) });
    expect(scoreOpportunity(big, profile).gates.some((g) => g.code === "beyond_capacity")).toBe(true);
  });
  it("keeps supplier programs and predictions non-actionable", () => {
    expect(scoreOpportunity(opp({ verificationClass: "supplier_registration" }), profile).actionable).toBe(false);
    expect(scoreOpportunity(opp({ verificationClass: "predicted" }), profile).actionable).toBe(false);
  });
  it("a large value with no known costs earns no margin points and no profit figure", () => {
    const big = opp({ publishedValue: { amount: 5_000_000, basis: "published_award" }, financial: defaultFinancialInputs() });
    const r = scoreOpportunity(big, profile);
    expect(r.financial.costsKnown).toBe(false);
    expect(r.components.find((c) => c.key === "margin")?.points).toBe(0);
  });
  it("confidence is independent of score and capped for sample data", () => {
    expect(scoreOpportunity(opp({ isSample: true }), profile).confidence).toBeLessThanOrEqual(20);
  });
  it("tiers and weight normalisation", () => {
    expect(tierFor(95).tier).toBe("S");
    expect(tierFor(85).tier).toBe("A");
    expect(tierFor(39.9).tier).toBe("F");
    const w = normalizeWeights({ capability: 40 });
    expect(Object.values(w).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 5);
  });
});

describe("eligibility analyst", () => {
  it("never marks unverified credentials as compliant", () => {
    const p = { ...profile, samRegistered: { name: "SAM", verified: false } };
    expect(evaluateRequirement({ id: "1", text: "Must be registered in SAM", mandatory: true, category: "registration", compliance: "pending_verification" }, p).compliance).toBe("pending_verification");
  });
  it("fails insufficient insurance", () => {
    const r = evaluateRequirement({ id: "1", text: "General liability insurance of $2,000,000 per occurrence", mandatory: true, category: "insurance", compliance: "pending_verification" }, profile);
    expect(r.compliance).toBe("not_compliant");
  });
});

describe("utilities", () => {
  it("cron matcher", () => {
    expect(cronMatches("15 11 * * *", new Date("2026-01-05T11:15:00Z"))).toBe(true);
    expect(cronMatches("*/15 * * * 1-5", new Date("2026-01-05T11:30:00Z"))).toBe(true);
    expect(cronMatches("0 13 * * 3", new Date("2026-01-05T13:00:00Z"))).toBe(false);
  });
  it("restricted screen", () => {
    expect(screenRestricted("Guided missile components").restricted).toBe(true);
    expect(screenRestricted("Office supplies", "7510").restricted).toBe(false);
    expect(screenRestricted("Small arms", "1005").restricted).toBe(true);
  });
});
