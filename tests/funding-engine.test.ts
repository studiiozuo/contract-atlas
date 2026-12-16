import { describe, expect, it } from "vitest";
import { blockingFlags, classifyHeuristic, compareLeads, leadDedupeKey, outreachComplianceFlags, priorityRule, qualify, sprintPhase, tierFor } from "../src/lib/funding/engine";
import type { FundingLead, InvestorContact } from "../src/lib/funding/types";

const base = (p: Partial<FundingLead> = {}): FundingLead => ({
  id: "l1", dedupeKey: "n:x", name: "X", category: "angel", fundingType: "safe", portfolio: [], recentActivity: [],
  signals: { invests: { ai: false, animation: false, media: false, creatorEconomy: false, consumerIp: false } },
  sourceIds: [], missing: [], unverified: [], status: "researched", contactStatus: "not_contacted", origin: "founder",
  discoveredAt: "2026-12-15T00:00:00Z", updatedAt: "2026-12-15T00:00:00Z", ...p,
});
const contact = (p: Partial<InvestorContact> = {}): InvestorContact => ({ id: "c", leadId: "l1", dedupeKey: "e:a@b.co", name: "A", channel: "email", value: "a@b.co", isDecisionMaker: true, sourceBacked: true, verified: true, createdAt: "", updatedAt: "", ...p });
const opts = { targetUsd: 500_000, deadline: "2026-12-24T23:59:00-08:00", now: new Date("2026-12-16T12:00:00Z") };

describe("qualification", () => {
  it("sums to at most 100 and respects component maxima", () => {
    const q = qualify(base({ warmIntro: { via: "Friend", confirmedByFounder: true }, decisionTimelineDays: 7, checkSizeMin: 25_000, checkSizeMax: 100_000, signals: { invests: { ai: true, animation: true, media: true, creatorEconomy: true, consumerIp: true }, rollingDecisions: true, individualDecisionMaker: true, lastDealDate: "2026-11-30", usActive: true } }), [contact()], opts);
    expect(q.total).toBeLessThanOrEqual(100);
    for (const c of q.components) expect(c.points).toBeLessThanOrEqual(c.max);
    expect(q.tier).toBe("immediate");
    expect(q.priorityRule).toBe(1);
  });
  it("scores an unknown lead low and gives no access points without a contact", () => {
    const q = qualify(base({ category: "ai_vc" }), [], opts);
    expect(q.tier).toBe("low");
    expect(q.components.find((c) => c.key === "access")!.points).toBe(0);
  });
  it("zeroes speed when an application deadline has passed", () => {
    const q = qualify(base({ category: "grant", fundingType: "grant", applicationDeadline: "2026-12-01" }), [], opts);
    expect(q.components.find((c) => c.key === "speed")!.points).toBe(0);
  });
  it("ignores opted-out contacts", () => {
    const q = qualify(base(), [contact({ optedOut: true })], opts);
    expect(q.access).toBe(0);
  });
  it("tiers at the stated thresholds", () => {
    expect([tierFor(90), tierFor(89), tierFor(75), tierFor(74), tierFor(60), tierFor(59)]).toEqual(["immediate", "high", "high", "secondary", "secondary", "low"]);
  });
});

describe("priority rules", () => {
  it("follow the closing-speed order", () => {
    expect(priorityRule(base({ warmIntro: { via: "x", confirmedByFounder: false } })).rank).toBe(1);
    expect(priorityRule(base({ category: "production_client", fundingType: "production_contract" })).rank).toBe(2);
    expect(priorityRule(base({ category: "entertainment_investor" })).rank).toBe(3);
    expect(priorityRule(base({ category: "brand_sponsor", fundingType: "sponsorship" })).rank).toBe(4);
    expect(priorityRule(base({ category: "production_financier" })).rank).toBe(5);
    expect(priorityRule(base()).rank).toBe(6);
    expect(priorityRule(base({ category: "ai_vc" })).rank).toBe(7);
    expect(priorityRule(base({ category: "grant", fundingType: "grant" })).rank).toBe(8);
  });
  it("sort puts disqualified last and higher tiers first", () => {
    const hi = { ...base({ id: "a", name: "A" }), qualification: qualify(base({ warmIntro: { via: "x", confirmedByFounder: true }, decisionTimelineDays: 5, checkSizeMax: 50_000, checkSizeMin: 25_000, signals: { invests: { ai: true, animation: true, media: true, creatorEconomy: false, consumerIp: false }, lastDealDate: "2026-12-01", usActive: true, individualDecisionMaker: true } }), [contact()], opts) };
    const lo = { ...base({ id: "b", name: "B", category: "grant", fundingType: "grant" }), qualification: qualify(base({ category: "grant" }), [], opts) };
    const dq = { ...hi, id: "c", status: "disqualified" as const };
    expect([dq, lo, hi].sort(compareLeads).map((l) => l.id)).toEqual(["a", "b", "c"]);
  });
});

describe("dedupe", () => {
  it("normalizes domains and company suffixes", () => {
    expect(leadDedupeKey({ name: "A", website: "https://www.Example.com/about" })).toBe(leadDedupeKey({ name: "B", website: "example.com" }));
    expect(leadDedupeKey({ name: "Acme Ventures, LLC" })).toBe(leadDedupeKey({ name: "acme" }));
    expect(leadDedupeKey({ name: "x", website: "linkedin.com/in/one" })).not.toBe(leadDedupeKey({ name: "y", website: "linkedin.com/in/two" }));
  });
});

describe("compliance", () => {
  it("blocks return promises and undetermined securities outreach", () => {
    const f = outreachComplianceFlags("We guarantee a 10x return", "safe", "undetermined");
    expect(blockingFlags(f).length).toBeGreaterThanOrEqual(2);
  });
  it("does not block commercial deals on the exemption", () => {
    expect(blockingFlags(outreachComplianceFlags("Would you like a pilot episode?", "production_contract", "undetermined"))).toEqual([]);
  });
  it("506(b) is advisory, not blocking", () => {
    const f = outreachComplianceFlags("Intro call?", "safe", "rule_506b");
    expect(f.length).toBe(1);
    expect(blockingFlags(f)).toEqual([]);
  });
});

describe("reply classification fallback", () => {
  it.each([
    ["Please remove me from your list", "opt_out"],
    ["We'll pass, not a fit for our thesis", "not_interested"],
    ["Happy to chat — here's my calendly", "meeting_requested"],
    ["Can you send the deck?", "information_requested"],
    ["You should talk to my partner Jane", "referred"],
  ])("%s → %s", (text, cls) => expect(classifyHeuristic(text).cls).toBe(cls));
});

describe("sprint", () => {
  it("maps Pacific dates to phases", () => {
    expect(sprintPhase(new Date("2026-12-16T20:00:00Z")).key).toBe("discovery");
    expect(sprintPhase(new Date("2026-12-24T07:30:00Z")).key).toBe("closing"); // Dec 23 PT
    expect(sprintPhase(new Date("2026-12-25T09:00:00Z")).key).toBe("post");
  });
});
