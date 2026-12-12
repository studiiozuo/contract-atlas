import { describe, expect, it } from "vitest";
import { buildGuide, localDeadline, type GuideDoc } from "../src/lib/solicitation-guide";

const notice = { title: "FY27 Q2 Bread", setAside: "No Set aside used", deadline: "2026-12-15T10:00:00-06:00", url: "https://sam.gov/opp/x/view", contacts: [{ name: "A Buyer", email: "a@agency.gov" }] };
const pdf = (pages: string[]): GuideDoc => ({ name: "RFQ.pdf", url: "https://sam.gov/x", kind: "pdf", pages });

const doc = pdf([
  "SOLICITATION/CONTRACT/ORDER FOR COMMERCIAL PRODUCTS STANDARD FORM 1449 NOTE: OFFEROR TO COMPLETE BLOCKS 12, 17, 23, 24 AND 30. OFFER DUE DATE / LOCAL TIME 12/15/2026 10:00 CT",
  "☒ 52.219-6 Notice of Total Small Business Set-Aside ☐ 52.225-3 Buy American--Free Trade Agreements ☒ 52.204-7 System for Award Management",
  "Questions will not be answered by telephone or in person. Quotations delivered by email shall be submitted to the following email addresses: a@agency.gov and b@agency.gov. Faxed quotations and photocopies will not be accepted.",
  "Award will be made to the lowest price technically acceptable offer. Fresh bread shall be delivered within 48 hours after baking. A sample of your food product may be requested prior to award.",
]);

describe("solicitation guide", () => {
  const g = buildGuide([doc], notice);
  const step = (id: string) => g.steps.find((s) => s.id === id)!;

  it("finds the form and every block the offeror completes", () => {
    expect(g.form).toMatchObject({ name: "SF 1449", blocks: "12, 17, 23, 24, 30" });
  });

  it("cites set-aside clauses with page numbers and flags the listing conflict", () => {
    const e = step("eligibility");
    const sa = e.items.find((i) => i.text.includes("52.219-6"));
    expect(sa?.cite?.page).toBe(2);
    expect(e.items.some((i) => /listing says no set-aside/.test(i.text))).toBe(true);
  });

  it("skips clauses shown with an empty checkbox", () => {
    expect(step("price").items.some((i) => /Buy American/.test(i.text))).toBe(false);
  });

  it("finds questions, evaluation, delivery, samples, submission and fax rules", () => {
    expect(step("questions").items[0].cite?.quote).toMatch(/not be answered by telephone/);
    const price = step("price").items.map((i) => i.cite?.quote ?? "").join(" ");
    expect(price).toMatch(/lowest price technically acceptable/);
    expect(price).toMatch(/48 hours/);
    expect(price).toMatch(/sample/);
    const submit = step("submit").items.map((i) => `${i.text} ${i.cite?.quote ?? ""}`).join(" ");
    expect(submit).toMatch(/a@agency\.gov and b@agency\.gov/);
    expect(submit).toMatch(/Faxed quotations/);
    expect(submit).toMatch(/Dec 15, 2026, 10:00 AM \(UTC-06:00\)/);
  });

  it("every quote is text from the document", () => {
    const all = doc.pages.join(" ").replace(/\s+/g, " ");
    for (const s of g.steps) for (const i of s.items) if (i.cite && i.cite.page) expect(all).toContain(i.cite.quote.replace(/^…|…$/g, "").slice(0, 40));
  });

  it("reports scanned or failed files instead of guessing", () => {
    const g2 = buildGuide([{ ...pdf(["", ""]), scanned: true }], notice);
    expect(g2.readable).toBe(0);
    expect(g2.unreadable[0].why).toMatch(/Scanned/);
  });

  it("formats deadlines in the buyer's own time", () => {
    expect(localDeadline("2026-12-28T09:00:00-05:00")).toBe("Dec 28, 2026, 9:00 AM (UTC-05:00)");
    expect(localDeadline("2026-12-28")).toBe("Dec 28, 2026");
  });
});
