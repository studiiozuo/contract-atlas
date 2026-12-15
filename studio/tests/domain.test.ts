import { describe, expect, it } from "vitest";
import { isCompanyDomain, normalizeDomain } from "../src/lib/domain";

describe("domain normalization (dedup key)", () => {
  it.each([
    ["https://www.Acme.com/about?x=1", "acme.com"],
    ["acme.com", "acme.com"],
    ["shop.acme.co.uk/products", "acme.co.uk"],
    ["dana@acme.io", "acme.io"],
    ["http://blog.studio.com.au", "studio.com.au"],
  ])("%s → %s", (input, out) => expect(normalizeDomain(input)).toBe(out));

  it("rejects hosts that cannot be companies", () => {
    expect(normalizeDomain("localhost")).toBeNull();
    expect(normalizeDomain("http://192.168.0.1")).toBeNull();
    expect(normalizeDomain("")).toBeNull();
    expect(isCompanyDomain("linkedin.com")).toBe(false);
    expect(isCompanyDomain("techcrunch.com")).toBe(false);
    expect(isCompanyDomain("irs.gov")).toBe(false);
    expect(isCompanyDomain("acme.com")).toBe(true);
  });
});
