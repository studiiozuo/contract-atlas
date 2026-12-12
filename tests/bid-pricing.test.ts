import { describe, expect, it } from "vitest";
import { priceBid, readiness, roundMicro, stressTest, toMicro, type PricingInputs } from "@/lib/engine/bid-pricing";

const base: PricingInputs = {
  lines: [
    { clin: "0001", qty: 11000, supplierUnitCost: 2.4, priceDecimals: 2, costVerified: true },
    { clin: "0002", qty: 6676, supplierUnitCost: 2.4, priceDecimals: 2, costVerified: true },
    { clin: "0003", qty: 1476992, supplierUnitCost: 0.07, priceDecimals: 4, costVerified: true },
  ],
  weeks: 13, freightPerWeek: 0, insurance: 0, admin: 0, financingRatePct: 0, contingencyPct: 0, marginPct: 0,
  supplierTermsDays: 30, govPayDays: 30, deposit: 0, cashAvailable: 0, committedFinancing: 0,
};

describe("decimal helpers", () => {
  it("rounds half up without float drift", () => {
    expect(roundMicro(toMicro(0.12345), 4)).toBe(123500);
    expect(roundMicro(toMicro(2.005), 2)).toBe(2010000);
    expect(toMicro(0.1) + toMicro(0.2)).toBe(toMicro(0.3));
  });
});

describe("priceBid", () => {
  it("at zero margin and no overhead, revenue equals supplier cost exactly", () => {
    const r = priceBid(base);
    // 11000*2.40 + 6676*2.40 + 1476992*0.07 = 26400 + 16022.40 + 103389.44
    expect(r.supplierCost).toBe(145811.84);
    expect(r.revenue).toBe(145811.84);
    expect(r.netProfit).toBe(0);
    expect(r.lines.map((l) => l.unitPrice)).toEqual([2.4, 2.4, 0.07]);
  });
  it("applies margin on price and keeps extended = unit x qty to the cent", () => {
    const r = priceBid({ ...base, marginPct: 10 });
    expect(r.lines[0].unitPrice).toBe(2.67); // 2.40 / 0.9 = 2.6667
    expect(r.lines[2].unitPrice).toBe(0.0778); // 0.07 / 0.9 = 0.07778
    expect(r.lines[0].extended).toBe(29370);
    expect(r.lines[2].extended).toBe(114909.98); // 1476992 * 0.0778 = 114909.9776
    expect(r.marginPct).toBeGreaterThan(9.9);
  });
  it("break-even unit price is the lowest quotable price covering cost", () => {
    const r = priceBid({ ...base, freightPerWeek: 100 });
    for (const l of r.lines) expect(l.breakEvenUnit).toBeGreaterThan(0);
    expect(r.lines[0].breakEvenUnit).toBeGreaterThanOrEqual(2.4);
  });
  it("working capital: supplier paid on delivery, government in 30 days", () => {
    const r = priceBid({ ...base, supplierTermsDays: 0, govPayDays: 30, cashAvailable: 10000 });
    // weekly cost 145811.84/13 = 11216.30; 5 weeks paid out before first receipt (days 0,7,14,21,28)
    expect(r.weeklyPurchase).toBe(11216.30);
    expect(r.maxDeficit).toBeCloseTo(11216.3 * 5, 0);
    expect(r.fundable).toBe(false);
    expect(r.fundingGap).toBeCloseTo(11216.3 * 5 - 10000, 0);
  });
  it("matched supplier and government terms need no working capital", () => {
    expect(priceBid(base).maxDeficit).toBe(0);
  });
  it("marks unverified costs as low confidence", () => {
    expect(priceBid({ ...base, lines: base.lines.map((l, i) => ({ ...l, costVerified: i > 0 })) }).confidence).toBe("low");
  });
});

describe("stressTest", () => {
  it("holds quoted prices fixed, so cost shocks cut profit", () => {
    const rows = stressTest({ ...base, marginPct: 10 });
    const b = rows.find((r) => r.name === "Base case")!, up = rows.find((r) => r.name.startsWith("Supplier costs"))!;
    expect(up.netProfit).toBeLessThan(b.netProfit);
    expect(rows.find((r) => r.name.includes("late"))!.maxDeficit).toBeGreaterThanOrEqual(b.maxDeficit);
  });
});

describe("readiness", () => {
  it("scores to the spec's weights and blocks on a hard failure", () => {
    const pricing = priceBid({ ...base, marginPct: 12 });
    const r = readiness({ supplier: "quoted_all", pricing, complianceMaterialTotal: 10, complianceMaterialResolved: 10, hardFailure: false, delivery: "confirmed", hoursToDeadline: 200, recurring: true });
    expect(r.parts.map((p) => p.max)).toEqual([20, 20, 20, 15, 10, 10, 5]);
    expect(r.total).toBe(20 + 15 + 20 + 15 + 10 + 10 + 5);
    expect(r.tier).toBe("High acquisition readiness");
    expect(readiness({ supplier: "quoted_all", pricing, complianceMaterialTotal: 10, complianceMaterialResolved: 10, hardFailure: true, delivery: "confirmed", hoursToDeadline: 200, recurring: true }).tier).toBe("Blocked");
  });
  it("halves the margin points when costs aren't from written quotes", () => {
    const pricing = priceBid({ ...base, marginPct: 20, lines: base.lines.map((l) => ({ ...l, costVerified: false })) });
    const r = readiness({ supplier: "discovered", pricing, complianceMaterialTotal: 4, complianceMaterialResolved: 1, hardFailure: false, delivery: "unknown", hoursToDeadline: 60, recurring: true });
    expect(r.parts.find((p) => p.key === "margin")!.points).toBe(10);
  });
});
