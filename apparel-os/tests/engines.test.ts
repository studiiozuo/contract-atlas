import { describe, expect, it } from "vitest";
import { calculate, contribution, DEFAULT_FINANCE } from "@/lib/engine/finance";
import { gap, milestones, STAGES } from "@/lib/engine/milestones";
import { screenText } from "@/lib/engine/ip";
import { ruleSpelling } from "@/lib/engine/qc";
import { seasonality, trendTotal, upcomingEvents } from "@/lib/engine/trends";
import { generateConcepts, reviseConcept } from "@/lib/engine/concepts";
import { buildListing, validateListing, CHANNEL_LIMITS } from "@/lib/engine/listing";
import { cronMatches } from "@/lib/cron";
import type { Product } from "@/lib/types";

describe("finance", () => {
  it("uses the specified defaults", () => {
    expect(DEFAULT_FINANCE).toMatchObject({ retailPrice: 30, productionCost: 12, shippingCost: 5, feesPct: 10, dailyOrderTarget: 100, conversionRate: 0.025, adsMonthly: 0 });
  });
  it("computes contribution per order: 30 - 12 - 5 - 10% = 10", () => {
    expect(contribution(30, 12, 5, 10)).toBe(10);
    const r = calculate(DEFAULT_FINANCE);
    expect(r.contributionPerOrder).toBe(10);
    expect(r.dailyRevenue).toBe(3000);
    expect(r.monthlyRevenue).toBe(90000);
    expect(r.requiredDailyVisitors).toBe(4000);
  });
  it("reports never break-even when each order loses money", () => {
    const r = calculate({ ...DEFAULT_FINANCE, retailPrice: 15 });
    expect(r.contributionPerOrder).toBeLessThan(0);
    expect(r.breakEvenOrdersPerDay).toBe(Infinity);
  });
});

describe("milestones & gap", () => {
  const base = { approvedDesigns: 50, liveProducts: 0, avgDailyOrders7d: 0, bestDayOrders: 0, revenueToDate: 0, orders7d: 0 };
  it("has 8 stages ending at 200 daily orders", () => {
    expect(STAGES).toHaveLength(8);
    expect(STAGES.at(-1)!.target).toBe(200);
  });
  it("measures progress from real counts", () => {
    const m = milestones(base);
    expect(m[0].pct).toBe(50);
    expect(m[0].reached).toBe(false);
    expect(m[2].current).toBe(0);
  });
  it("labels conversion as an assumption until sessions are reported", () => {
    const g = gap(base, 100, 0.025);
    expect(g.conversionIsAssumption).toBe(true);
    expect(g.requiredDailyVisitors).toBe(4000);
    expect(g.productsRequired).toBeNull();
    const g2 = gap({ ...base, sessions7d: 7000, orders7d: 70, liveProducts: 100 }, 100, 0.025);
    expect(g2.conversionIsAssumption).toBe(false);
    expect(g2.measuredConversionRate).toBeCloseTo(0.01);
    expect(g2.productsRequired).toBe(1000);
  });
});

describe("IP screen", () => {
  it("flags brands, characters, leagues and slogans", () => {
    expect(screenText("Vintage Nike Racing Club").status).toBe("flagged");
    expect(screenText("Pikachu summer").status).toBe("flagged");
    expect(screenText("JUST DO IT").status).toBe("flagged");
    expect(screenText("NFL Sunday").hits).toContain("nfl");
  });
  it("does not flag substrings of ordinary words", () => {
    expect(screenText("Mountain Coffee Club").status).toBe("clear");
    expect(screenText("Vanishing point").status).toBe("clear"); // contains "van"
  });
  it("routes affiliation wording to review", () => {
    expect(screenText("Official fan club").status).toBe("review");
  });
});

describe("rule spelling", () => {
  it("catches repeated words and long lines", () => {
    expect(ruleSpelling(["the the club"]).ok).toBe(false);
    expect(ruleSpelling(["a".repeat(2) + " very long line that keeps going past the limit"]).ok).toBe(false);
    expect(ruleSpelling(["Coastal Club", "Est. 1987"]).ok).toBe(true);
  });
});

describe("trends", () => {
  it("weights total to 100 and scores within range", () => {
    // competition and IP risk count against a trend
    expect(trendTotal({ demand: 100, competition: 0, audience: 100, seasonality: 100, profit: 100, organic: 100, ipRisk: 0 })).toBe(100);
    expect(trendTotal({ demand: 0, competition: 100, audience: 0, seasonality: 0, profit: 0, organic: 0, ipRisk: 100 })).toBe(0);
  });
  it("seasonality peaks in the lead window and is zero after the event", () => {
    const today = new Date("2026-06-01T00:00:00Z");
    expect(seasonality(new Date("2026-06-15T00:00:00Z"), 30, today)).toBe(100);
    expect(seasonality(new Date("2026-05-20T00:00:00Z"), 30, today)).toBe(0);
    expect(upcomingEvents(today, 120).length).toBeGreaterThan(0);
  });
});

describe("concepts", () => {
  it("is deterministic for a seed and produces distinct concepts", () => {
    const a = generateConcepts({ category: "Vintage collegiate", count: 5, seed: 42 });
    const b = generateConcepts({ category: "Vintage collegiate", count: 5, seed: 42 });
    expect(a).toEqual(b);
    expect(new Set(a.map((c) => c.headline)).size).toBe(5); // no repeats within a batch
    const used = a.slice(0, 3).map((x) => x.headline);
    const c = generateConcepts({ category: "Vintage collegiate", count: 2, seed: 9, avoid: used });
    for (const x of c) expect(used).not.toContain(x.headline);
    for (const c of a) expect(screenText(c.headline, c.subline, c.tagline).status).not.toBe("flagged");
  });
  it("revision creates a changed concept and never mutates the original", () => {
    const [c] = generateConcepts({ category: "Outdoor adventure", count: 1, seed: 7 });
    const before = JSON.stringify(c);
    const r = reviseConcept(c, "make it more minimal and remove the distressed texture", 99);
    expect(JSON.stringify(c)).toBe(before);
    expect(r.changes.length).toBeGreaterThan(0);
    expect(r.concept.distress).toBeLessThanOrEqual(c.distress);
  });
});

describe("listing builders", () => {
  const p = {
    id: "p1", designId: "d1", name: "Coastal Club", sku: "GT-1", status: "ready_to_publish", retailPrice: 30, productionCost: 12, shippingCost: 5, feesPct: 10,
    description: "Soft tee.", seoKeywords: ["coastal", "beach club", "summer shirt", "retro beach", "sea", "sun", "waves", "surf", "boat", "sail", "ocean", "anchor", "tide", "harbor", "dock"],
    sizes: ["S", "M", "L"], sizeChart: [], variants: [], colors: [{ name: "White", hex: "#ffffff" }], imageAssetIds: ["a1"],
  } as unknown as Product;
  it("respects Etsy limits (140 title, 13 tags, 20 chars)", () => {
    const l = buildListing("etsy", p, { brand: "B", disclosures: { ai: "AI-assisted design.", production: "Printed by our production partner." }, garmentName: "Unisex tee" });
    expect(l.title.length).toBeLessThanOrEqual(CHANNEL_LIMITS.etsy.title);
    expect(l.tags.length).toBeLessThanOrEqual(13);
    expect(l.tags.every((t) => t.length <= 20)).toBe(true);
    expect(validateListing("etsy", l).every((v) => v.passed)).toBe(true);
  });
  it("fails validation without images or price", () => {
    const l = buildListing("shopify", { ...p, imageAssetIds: [], retailPrice: 0 } as Product, { brand: "B", disclosures: { ai: "", production: "Production partner" }, garmentName: "Tee" });
    const v = validateListing("shopify", l);
    expect(v.find((x) => x.label === "Images")!.passed).toBe(false);
  });
});

describe("cron", () => {
  it("matches 5-field expressions in UTC", () => {
    expect(cronMatches("15 13 * * *", new Date("2026-03-01T13:15:00Z"))).toBe(true);
    expect(cronMatches("15 13 * * *", new Date("2026-03-01T13:16:00Z"))).toBe(false);
    expect(cronMatches("0 */3 * * *", new Date("2026-03-01T06:00:00Z"))).toBe(true);
    expect(cronMatches("0 */3 * * *", new Date("2026-03-01T07:00:00Z"))).toBe(false);
    expect(cronMatches("0 9 * * 1-5", new Date("2026-03-02T09:00:00Z"))).toBe(true); // Monday
    expect(cronMatches("0 9 * * 1-5", new Date("2026-03-01T09:00:00Z"))).toBe(false); // Sunday
  });
});
