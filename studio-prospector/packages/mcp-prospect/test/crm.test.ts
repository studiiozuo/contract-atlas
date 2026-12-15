import { beforeEach, describe, expect, it } from "vitest";
import { SCORE_MAX } from "@sp/db";
import { call, GOOD_BODY, makeCtx, ok, prisma, resetDb } from "./helpers.js";

beforeEach(resetDb);
const ctx = makeCtx();

const breakdown = (pts: number[]) =>
  Object.fromEntries(Object.entries(SCORE_MAX).map(([k, max], i) => [k, { points: pts[i] ?? 0, max }]));

async function lead() {
  const { company } = await ok(ctx, "upsert_company", { name: "Ledgerline", domain: "https://www.Ledgerline.io/about", industry: "SaaS" });
  const { contact } = await ok(ctx, "upsert_contact", { companyId: company.id, email: "Marketing@ledgerline.io", name: "Priya" });
  return { company, contact };
}

describe("upsert_company", () => {
  it("dedupes by normalized domain and only fills gaps", async () => {
    const a = await ok(ctx, "upsert_company", { name: "Acme", domain: "acme.com", industry: "SaaS" });
    const b = await ok(ctx, "upsert_company", { name: "ACME Inc", domain: "https://www.acme.com/", industry: "Other", location: "Austin" });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.company.id).toBe(a.company.id);
    expect(b.company).toMatchObject({ name: "Acme", industry: "SaaS", location: "Austin", status: "new" });
    expect(await prisma.company.count()).toBe(1);
    expect(await prisma.leadEvent.count({ where: { kind: "created" } })).toBe(1);
  });

  it("skips suppressed domains", async () => {
    await prisma.suppression.create({ data: { kind: "domain", value: "nope.com", reason: "manual" } });
    const r = await ok(ctx, "upsert_company", { name: "Nope", domain: "nope.com" });
    expect(r).toMatchObject({ suppressed: true, company: null });
    expect(await prisma.company.count()).toBe(0);
  });
});

describe("upsert_contact", () => {
  it("lowercases, flags role inboxes and upserts by email", async () => {
    const { company, contact } = await lead();
    expect(contact).toMatchObject({ email: "marketing@ledgerline.io", isRoleAddress: true });
    await ok(ctx, "upsert_contact", { companyId: company.id, email: "marketing@ledgerline.io", role: "Head of Marketing" });
    const all = await prisma.contact.findMany();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ name: "Priya", role: "Head of Marketing" });
  });

  it("refuses consumer and suppressed addresses", async () => {
    const { company } = await lead();
    expect(await call(ctx, "upsert_contact", { companyId: company.id, email: "someone@gmail.com" })).toMatchObject({ ok: false, code: "free_mail" });
    await prisma.suppression.create({ data: { kind: "email", value: "gone@ledgerline.io", reason: "unsubscribe" } });
    expect(await call(ctx, "upsert_contact", { companyId: company.id, email: "gone@ledgerline.io" })).toMatchObject({ ok: false, code: "suppressed" });
  });

  it("needs an existing company", async () => {
    expect(await call(ctx, "upsert_contact", { companyId: "missing", email: "a@b.com" })).toMatchObject({ ok: false, code: "not_found" });
  });
});

describe("save_research", () => {
  it("saves research and moves new leads to researched", async () => {
    const { company } = await lead();
    const r = await ok(ctx, "save_research", {
      companyId: company.id, websiteSummary: "AP automation", hasVideoOnSite: false,
      recentTriggers: [{ type: "funding", detail: "Series A" }], painPoints: ["text-heavy homepage"],
      sourcesFetched: ["https://ledgerline.io/"],
    });
    expect(r.status).toBe("researched");
    expect((await prisma.company.findUniqueOrThrow({ where: { id: company.id } })).status).toBe("researched");
    // Saving again replaces rather than duplicates.
    await ok(ctx, "save_research", { companyId: company.id, websiteSummary: "v2", hasVideoOnSite: true });
    expect(await prisma.research.count()).toBe(1);
  });
});

describe("save_score", () => {
  it("qualifies at or above the minimum score", async () => {
    const { company } = await lead();
    const r = await ok(ctx, "save_score", { companyId: company.id, total: 60, breakdown: breakdown([25, 25, 10]), reasoning: "fits" });
    expect(r.status).toBe("qualified");
  });

  it("disqualifies below the minimum and records the reason", async () => {
    const { company } = await lead();
    await ok(ctx, "save_score", { companyId: company.id, total: 34, breakdown: breakdown([5, 20, 2, 0, 7]), reasoning: "too small" });
    const c = await prisma.company.findUniqueOrThrow({ where: { id: company.id } });
    expect(c.status).toBe("disqualified");
    expect(c.statusReason).toMatch(/^Score 34 < 60: too small/);
  });

  it("follows the threshold in Settings", async () => {
    await prisma.settings.update({ where: { id: "default" }, data: { minScore: 30 } });
    const { company } = await lead();
    const r = await ok(ctx, "save_score", { companyId: company.id, total: 34, breakdown: breakdown([5, 20, 2, 0, 7]), reasoning: "ok" });
    expect(r.status).toBe("qualified");
  });

  it("rejects a total that doesn't match the breakdown", async () => {
    const { company } = await lead();
    const r = await call(ctx, "save_score", { companyId: company.id, total: 90, breakdown: breakdown([25]), reasoning: "x" });
    expect(r).toMatchObject({ ok: false, code: "invalid_score" });
  });

  it("does not demote a lead that was already contacted", async () => {
    const { company } = await lead();
    await prisma.company.update({ where: { id: company.id }, data: { status: "contacted" } });
    const r = await ok(ctx, "save_score", { companyId: company.id, total: 10, breakdown: breakdown([10]), reasoning: "x" });
    expect(r.status).toBe("contacted");
  });
});

describe("create_message_draft", () => {
  it("saves a compliant draft as draft (never approved)", async () => {
    const { company, contact } = await lead();
    const r = await ok(ctx, "create_message_draft", { companyId: company.id, contactId: contact.id, type: "initial", subject: "Idea", body: GOOD_BODY });
    expect(r.message.status).toBe("draft");
    expect(r.words).toBeLessThanOrEqual(90);
  });

  it("enforces the 90-word pitch limit", async () => {
    const { company, contact } = await lead();
    const long = "word ".repeat(91) + "{{portfolioUrl}}\n\n{{senderName}}\n{{postalAddress}}\n{{unsubscribeUrl}}";
    const r = await call(ctx, "create_message_draft", { companyId: company.id, contactId: contact.id, type: "initial", subject: "Idea", body: long });
    expect(r).toMatchObject({ ok: false, code: "too_long" });
  });

  it("requires sender, address, unsubscribe and (for the first email) portfolio placeholders", async () => {
    const { company, contact } = await lead();
    const r = await call(ctx, "create_message_draft", { companyId: company.id, contactId: contact.id, type: "initial", subject: "Idea", body: "Hi there, short pitch.\n\n{{senderName}}" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/\{\{postalAddress\}\}, \{\{unsubscribeUrl\}\}, \{\{portfolioUrl\}\}/);
    const followup = "Quick follow-up.\n\n{{senderName}}\n{{postalAddress}}\n{{unsubscribeUrl}}";
    await ok(ctx, "create_message_draft", { companyId: company.id, contactId: contact.id, type: "followup1", subject: "Re: Idea", body: followup });
  });

  it("refuses suppressed contacts and domains", async () => {
    const { company, contact } = await lead();
    await prisma.suppression.create({ data: { kind: "domain", value: "ledgerline.io", reason: "unsubscribe" } });
    const r = await call(ctx, "create_message_draft", { companyId: company.id, contactId: contact.id, type: "initial", subject: "Idea", body: GOOD_BODY });
    expect(r).toMatchObject({ ok: false, code: "suppressed" });
  });

  it("refuses contacts from another company", async () => {
    const { contact } = await lead();
    const { company: other } = await ok(ctx, "upsert_company", { name: "Other", domain: "other.com" });
    const r = await call(ctx, "create_message_draft", { companyId: other.id, contactId: contact.id, type: "initial", subject: "Idea", body: GOOD_BODY });
    expect(r).toMatchObject({ ok: false, code: "not_found" });
  });

  it("redrafts a draft but never overwrites an approved or sent message", async () => {
    const { company, contact } = await lead();
    const args = { companyId: company.id, contactId: contact.id, type: "initial", subject: "Idea", body: GOOD_BODY };
    const first = await ok(ctx, "create_message_draft", args);
    const second = await ok(ctx, "create_message_draft", { ...args, subject: "Idea v2" });
    expect(second.message.id).toBe(first.message.id);
    await prisma.message.update({ where: { id: first.message.id }, data: { status: "sent" } });
    expect(await call(ctx, "create_message_draft", args)).toMatchObject({ ok: false, code: "already_exists" });
  });
});

describe("reads", () => {
  it("get_lead returns everything about a company", async () => {
    const { company } = await lead();
    const l = await ok(ctx, "get_lead", { id: company.id });
    expect(l.contacts).toHaveLength(1);
    expect(l.events[0].kind).toBe("created");
    expect(await call(ctx, "get_lead", { id: "nope" })).toMatchObject({ ok: false, code: "not_found" });
  });

  it("list_leads filters by status, score and search, and sorts by score", async () => {
    const mk = async (name: string, total: number) => {
      const { company } = await ok(ctx, "upsert_company", { name, domain: `${name.toLowerCase()}.com`, industry: "SaaS" });
      await ok(ctx, "save_score", { companyId: company.id, total, breakdown: breakdown([25, 25, 20, 20, 10].map((m, i, a) => Math.max(0, Math.min(m, total - a.slice(0, i).reduce((x, y) => x + y, 0))))), reasoning: "x" });
    };
    await mk("Alpha", 30); await mk("Beta", 50); await mk("Gamma", 70);
    const q = await ok(ctx, "list_leads", { status: "qualified" });
    expect(q.leads.map((l: any) => l.name)).toEqual(["Gamma"]);
    const s = await ok(ctx, "list_leads", { orderBy: "score", direction: "desc", minScore: 40 });
    expect(s.leads.map((l: any) => l.name)).toEqual(["Gamma", "Beta"]);
    expect((await ok(ctx, "list_leads", { search: "alp" })).total).toBe(1);
    expect((await ok(ctx, "list_leads", { status: ["qualified", "disqualified"], limit: 1 })).leads).toHaveLength(1);
  });

  it("get_settings and check_suppression", async () => {
    expect((await ok(ctx, "get_settings", {})).minScore).toBe(60);
    await prisma.suppression.create({ data: { kind: "domain", value: "acme.com", reason: "bounce" } });
    expect(await ok(ctx, "check_suppression", { email: "Jane@Acme.com" })).toMatchObject({ suppressed: true, matched: "acme.com", reason: "bounce" });
    expect(await ok(ctx, "check_suppression", { domain: "https://www.acme.com" })).toMatchObject({ suppressed: true });
    expect(await ok(ctx, "check_suppression", { domain: "other.com" })).toMatchObject({ suppressed: false });
  });
});
