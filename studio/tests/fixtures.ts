import type { Company, Contact, FundingEvent, WebsiteAudit } from "../src/lib/types";

export const company = (p: Partial<Company> = {}): Company => ({
  id: "co_1", name: "Acme Robotics", domain: "acme-robotics.com", website: "https://acme-robotics.com", industry: "AI startups",
  socialLinks: [], stage: "new", confidence: "medium", discoveredAt: "2026-12-01T00:00:00Z", discoveredBy: "manual", sources: [], updatedAt: "2026-12-01T00:00:00Z", ...p,
});
export const funding = (p: Partial<FundingEvent> = {}): FundingEvent => ({
  id: "fe_1", companyId: "co_1", kind: "raised", round: "Seed", amountUsd: 3_000_000, announcedOn: "2026-10-01", sourceUrl: "https://news.test/acme", confidence: "high", provenance: "verified", createdAt: "2026-12-01T00:00:00Z", ...p,
});
export const contact = (p: Partial<Contact> = {}): Contact => ({
  id: "ct_1", companyId: "co_1", name: "Dana Lee", title: "CEO", email: "dana@acme-robotics.com", emailSource: "https://acme-robotics.com/team", source: "https://acme-robotics.com/team", verification: "verified", createdAt: "2026-12-01T00:00:00Z", ...p,
});
export const audit = (p: Partial<WebsiteAudit> = {}): WebsiteAudit => ({
  id: "wa_1", companyId: "co_1", url: "https://acme-robotics.com", fetchedAt: "2026-12-01T00:00:00Z", httpStatus: 200, robotsAllowed: true,
  title: "Acme Robotics", metaDescription: "Warehouse robots that learn", headings: ["Robots that learn your warehouse in a day"], wordCount: 900,
  videoEmbeds: [], hasVideo: false, animationMentioned: false, socialLinks: [], contactPages: [], teamPages: [], emailsFound: [], productComplexityHints: ["platform", "api"], pagesFetched: ["https://acme-robotics.com"], ...p,
});
