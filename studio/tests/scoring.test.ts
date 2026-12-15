import { describe, expect, it } from "vitest";
import { scoreLead, tierFor, priorityColor, estimateDeal } from "../src/lib/engine/scoring";
import { industryProfile, DEFAULT_PACKAGES } from "../src/lib/defaults";
import { audit, company, contact, funding } from "./fixtures";

const base = { industry: industryProfile("AI startups"), social: [], signals: [], contacts: [], funding: [], sourceCount: 1 };

describe("lead scoring", () => {
  it("is bounded 0..100 and the seven criteria sum to the total", () => {
    const s = scoreLead({ ...base, company: company(), audit: audit(), funding: [funding()], contacts: [contact()] });
    expect(s.total).toBeGreaterThanOrEqual(0);
    expect(s.total).toBeLessThanOrEqual(100);
    expect(s.breakdown.map((b) => b.max)).toEqual([20, 20, 15, 15, 15, 10, 5]);
    expect(s.breakdown.reduce((a, b) => a + b.points, 0)).toBe(s.total);
    for (const b of s.breakdown) expect(b.points).toBeLessThanOrEqual(b.max);
  });

  it("gives zero budget points for an offering target (not funds raised)", () => {
    const s = scoreLead({ ...base, company: company(), funding: [funding({ kind: "offering_target", amountUsd: 5_000_000 })] });
    const budget = s.breakdown.find((b) => b.key === "budget")!;
    expect(budget.points).toBe(0);
    expect(budget.evidence.some((e) => /not counted/i.test(e.text))).toBe(true);
  });

  it("counts verified funds raised as budget evidence", () => {
    const s = scoreLead({ ...base, company: company(), funding: [funding({ amountUsd: 12_000_000 })] });
    expect(s.breakdown.find((b) => b.key === "budget")!.points).toBe(15);
  });

  it("lists missing information instead of inventing evidence", () => {
    const s = scoreLead({ ...base, company: company() });
    const access = s.breakdown.find((b) => b.key === "access")!;
    expect(access.points).toBe(0);
    expect(access.missing.length).toBeGreaterThan(0);
  });

  it("scores more evidence higher (monotonic)", () => {
    const thin = scoreLead({ ...base, company: company() }).total;
    const rich = scoreLead({ ...base, company: company(), audit: audit(), funding: [funding()], contacts: [contact()], sourceCount: 6 }).total;
    expect(rich).toBeGreaterThan(thin);
  });

  it("labels demo evidence as demo", () => {
    const s = scoreLead({ ...base, company: company({ demo: true }), audit: audit({ demo: true }), contacts: [contact({ demo: true })] });
    const provs = s.breakdown.flatMap((b) => b.evidence.map((e) => e.provenance));
    expect(provs).not.toContain("verified");
  });

  it("maps tiers and map colors at the documented boundaries", () => {
    expect([95, 94, 90, 89, 80, 79, 70, 69, 60, 59].map(tierFor)).toEqual(["elite", "immediate", "immediate", "high", "high", "qualified", "qualified", "nurture", "nurture", "low"]);
    expect(priorityColor(92).name).toBe("Green");
    expect(priorityColor(85).name).toBe("Blue");
    expect(priorityColor(75).name).toBe("Yellow");
    expect(priorityColor(65).name).toBe("Orange");
    expect(priorityColor(undefined).name).toBe("Gray");
  });

  it("estimates deals from the package list", () => {
    const d = estimateDeal(85, [], 10, DEFAULT_PACKAGES);
    expect(d).toBeTruthy();
  });
});
