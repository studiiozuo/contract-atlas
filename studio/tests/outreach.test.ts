import { describe, expect, it } from "vitest";
import { complianceChecks, templateDrafts, verifiedReference } from "../src/lib/engine/outreach";
import { defaultSettings } from "../src/lib/defaults";
import { audit, company, contact } from "./fixtures";

const settings = { ...defaultSettings(), senderName: "Sam", senderEmail: "sam@studio.test", postalAddress: "1 Main St, Austin TX" };
const ok = (checks: { ok: boolean }[]) => checks.every((c) => c.ok);
const msg = { channel: "email" as const, to: "dana@acme-robotics.com", subject: "An animated explainer idea for Acme", body: "Hi Dana — saw your site's headline. Sam" };

describe("outreach compliance gate", () => {
  it("passes a complete, verified email", () => {
    expect(ok(complianceChecks(msg, { company: company(), contact: contact(), suppressed: [], settings, hasVerifiedReference: true }))).toBe(true);
  });
  it("blocks suppressed addresses and domains", () => {
    const sup = [{ id: "acme-robotics.com", value: "acme-robotics.com", kind: "domain" as const, reason: "unsubscribed" as const, addedAt: "" }];
    expect(ok(complianceChecks(msg, { company: company(), contact: contact(), suppressed: sup, settings, hasVerifiedReference: true }))).toBe(false);
  });
  it("blocks unverified or unlisted recipients (no guessed emails)", () => {
    expect(ok(complianceChecks({ ...msg, to: "ceo@acme-robotics.com" }, { company: company(), contact: contact(), suppressed: [], settings, hasVerifiedReference: true }))).toBe(false);
    expect(ok(complianceChecks(msg, { company: company(), contact: contact({ verification: "unverified" }), suppressed: [], settings, hasVerifiedReference: true }))).toBe(false);
  });
  it("requires a postal address and sender identity for email", () => {
    expect(ok(complianceChecks(msg, { company: company(), contact: contact(), suppressed: [], settings: { ...settings, postalAddress: "" }, hasVerifiedReference: true }))).toBe(false);
  });
  it("rejects fake Re: subjects, guarantees, placeholders and demo companies", () => {
    const ctx = { company: company(), contact: contact(), suppressed: [], settings, hasVerifiedReference: true };
    expect(ok(complianceChecks({ ...msg, subject: "Re: our call" }, ctx))).toBe(false);
    expect(ok(complianceChecks({ ...msg, body: "We guarantee 10x ROI" }, ctx))).toBe(false);
    expect(ok(complianceChecks({ ...msg, body: "Hi [Your name]" }, ctx))).toBe(false);
    expect(ok(complianceChecks(msg, { ...ctx, company: company({ demo: true }) }))).toBe(false);
  });
  it("requires a verified reference to the prospect", () => {
    expect(ok(complianceChecks(msg, { company: company(), contact: contact(), suppressed: [], settings, hasVerifiedReference: false }))).toBe(false);
    expect(verifiedReference({ company: company(), portfolio: [], audit: null, settings, channel: "email" })).toBeNull();
    expect(verifiedReference({ company: company(), portfolio: [], audit: audit(), settings, channel: "email" })).toMatch(/warehouse/i);
  });
  it("drafts three variants", () => {
    const d = templateDrafts({ company: company(), contact: contact(), portfolio: [], audit: audit(), settings, channel: "email" });
    expect(d.map((x) => x.variant)).toEqual(["short", "creative", "executive"]);
  });
});
