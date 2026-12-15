import { describe, expect, it } from "vitest";
import { isRoleAddress, normalizeDomain, ScoreBreakdown } from "../src/types.js";
import { resolveDatabaseUrl } from "../src/client.js";

describe("normalizeDomain", () => {
  it.each([
    ["https://www.Acme.com/about?x=1", "acme.com"],
    ["acme.co.uk", "acme.co.uk"],
    ["http://shop.acme.com", "shop.acme.com"],
    ["WWW.ACME.COM.", "acme.com"],
  ])("%s -> %s", (input, out) => expect(normalizeDomain(input)).toBe(out));

  it("rejects junk", () => {
    expect(normalizeDomain("")).toBeNull();
    expect(normalizeDomain("localhost")).toBeNull();
    expect(normalizeDomain("not a url")).toBeNull();
  });
});

describe("isRoleAddress", () => {
  it("detects shared inboxes", () => {
    expect(isRoleAddress("marketing@acme.com")).toBe(true);
    expect(isRoleAddress("Hello@acme.com")).toBe(true);
    expect(isRoleAddress("jane.doe@acme.com")).toBe(false);
  });
});

describe("ScoreBreakdown", () => {
  it("requires all five components", () => {
    const c = { points: 1, max: 5 };
    expect(ScoreBreakdown.safeParse({ industryFit: c, videoGap: c, budgetSignals: c, triggers: c }).success).toBe(false);
    expect(ScoreBreakdown.safeParse({ industryFit: c, videoGap: c, budgetSignals: c, triggers: c, contactFound: c }).success).toBe(true);
  });
});

describe("resolveDatabaseUrl", () => {
  it("anchors relative SQLite paths to packages/db", () => {
    expect(resolveDatabaseUrl("file:./dev.db")).toMatch(/packages\/db\/dev\.db$/);
    expect(resolveDatabaseUrl("file:/abs/x.db")).toBe("file:/abs/x.db");
    expect(resolveDatabaseUrl("postgresql://h/db")).toBe("postgresql://h/db");
  });
});
