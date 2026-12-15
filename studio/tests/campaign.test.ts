import { describe, expect, it } from "vitest";
import { parseCampaign } from "../src/lib/engine/campaign-parser";

describe("natural-language campaign parser", () => {
  it("parses the AI startup example", () => {
    const p = parseCampaign("Find 50 AI startups in California that raised funding in the last 12 months and need animated product explainers.");
    expect(p.count).toBe(50);
    expect(p.industries).toContain("AI startups");
    expect(p.locations).toContain("California");
    expect(p.requireFunding).toBe(true);
    expect(p.queries.length).toBeGreaterThan(0);
    expect(p.queries.length).toBeLessThanOrEqual(8);
  });
  it("parses the music label example", () => {
    const p = parseCampaign("Find 30 independent music labels in Atlanta that could use animated music videos.");
    expect(p.count).toBe(30);
    expect(p.industries).toContain("Music labels");
    expect(p.locations).toContain("Atlanta");
    expect(p.requireFunding).toBe(false);
  });
  it("caps the count", () => {
    expect(parseCampaign("Find 5000 SaaS companies").count).toBe(200);
  });
});
