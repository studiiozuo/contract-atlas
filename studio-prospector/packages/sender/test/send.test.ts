import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@sp/db";
import { approveMessages, editMessage, rejectMessages, resolveStuck, unapproveMessage } from "../src/approval.js";
import { planQueue } from "../src/queue.js";
import { FatalSendError, sendOne } from "../src/send.js";
import { DAY, fakeMailer, lead, MAIL, resetDb } from "./helpers.js";

beforeEach(() => resetDb());

const ctx = (mailer = fakeMailer(), at = new Date()) => ({ prisma, mailer, mail: MAIL, now: () => at });

describe("sendOne", () => {
  it("sends an approved first email with an honest sender, footer and unsubscribe headers", async () => {
    const { msgs, company, contact } = await lead();
    const mailer = fakeMailer();
    const r = await sendOne(ctx(mailer), msgs.initial);
    expect(r.status).toBe("sent");
    const mail = mailer.sent[0]!;
    expect(mail.from).toEqual({ name: "Sam Lee", address: "sam@framestudio.com" });
    expect(mail.to).toBe(contact.email);
    expect(mail.subject).toBe("An idea for Frame Studio");
    expect(mail.text).toContain("12 Real Rd, Austin, TX 78701, USA");
    expect(mail.headers["List-Unsubscribe"]).toMatch(/^<https:\/\/unsub\.studio\.com\/u\/.+>, <mailto:sam@framestudio\.com\?subject=unsubscribe>$/);
    expect(mail.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(mail.messageId).toMatch(new RegExp(`^<sp\\.${msgs.initial}\\.[0-9a-f]{12}@framestudio\\.com>$`));

    const m = await prisma.message.findUniqueOrThrow({ where: { id: msgs.initial } });
    expect(m.status).toBe("sent");
    expect(m.providerMessageId).toBe(mail.messageId);
    expect((await prisma.company.findUniqueOrThrow({ where: { id: company.id } })).status).toBe("contacted");
  });

  it("never sends a draft or a rejected email", async () => {
    const { msgs } = await lead({ approve: [] });
    const mailer = fakeMailer();
    expect((await sendOne(ctx(mailer), msgs.initial)).status).toBe("skipped");
    await rejectMessages(prisma, [msgs.initial]);
    expect((await sendOne(ctx(mailer), msgs.initial)).status).toBe("skipped");
    expect(mailer.sent).toHaveLength(0);
  });

  it("checks the suppression list at send time", async () => {
    const { msgs, company } = await lead();
    await prisma.suppression.create({ data: { kind: "domain", value: company.domain!, reason: "manual" } });
    const mailer = fakeMailer();
    const r = await sendOne(ctx(mailer), msgs.initial);
    expect(r).toMatchObject({ status: "skipped", reason: "Suppressed" });
    expect(mailer.sent).toHaveLength(0);
  });

  it("won't send to test domains or with a placeholder identity", async () => {
    const a = await lead({ email: "x@acme.example" });
    expect(await sendOne(ctx(), a.msgs.initial)).toMatchObject({ status: "skipped", reason: "acme.example is a test domain" });
    const b = await lead();
    await prisma.settings.update({ where: { id: "default" }, data: { studioName: "[STUDIO NAME]" } });
    const mailer = fakeMailer();
    expect((await sendOne(ctx(mailer), b.msgs.initial)).status).toBe("skipped");
    expect(mailer.sent).toHaveLength(0);
  });

  it("enforces the daily cap", async () => {
    await resetDb({ dailySendCap: 1 });
    const a = await lead(), b = await lead();
    const mailer = fakeMailer();
    expect((await sendOne(ctx(mailer), a.msgs.initial)).status).toBe("sent");
    expect(await sendOne(ctx(mailer), b.msgs.initial)).toMatchObject({ status: "skipped", reason: "Daily cap reached" });
    // Tomorrow it goes.
    expect((await sendOne(ctx(mailer, new Date(Date.now() + DAY)), b.msgs.initial)).status).toBe("sent");
  });

  it("sends follow-ups only after 4 and 9 days, threaded, and stops when they reply", async () => {
    const { msgs } = await lead();
    const t0 = new Date();
    const mailer = fakeMailer();
    await sendOne(ctx(mailer, t0), msgs.initial);

    const at = (d: number) => new Date(t0.getTime() + d * DAY + 60_000);
    expect((await sendOne(ctx(mailer, at(3)), msgs.followup1)).status).toBe("skipped");
    expect((await sendOne(ctx(mailer, at(9)), msgs.followup2)).status).toBe("skipped"); // follow-up 1 still pending
    expect((await sendOne(ctx(mailer, at(4)), msgs.followup1)).status).toBe("sent");
    expect(mailer.sent[1]!.inReplyTo).toBe(mailer.sent[0]!.messageId);

    expect((await sendOne(ctx(mailer, at(8)), msgs.followup2)).status).toBe("skipped");
    // They reply before day 9: follow-up 2 must not go.
    await prisma.message.update({ where: { id: msgs.followup1 }, data: { status: "replied" } });
    const r = await sendOne(ctx(mailer, at(9)), msgs.followup2);
    expect(r).toMatchObject({ status: "skipped", reason: "They replied" });
    expect(mailer.sent).toHaveLength(2);
  });

  it("uses the follow-up days from Settings", async () => {
    await resetDb({ followupDays: [2, 5] });
    const { msgs } = await lead();
    const t0 = new Date();
    const mailer = fakeMailer();
    await sendOne(ctx(mailer, t0), msgs.initial);
    expect((await sendOne(ctx(mailer, new Date(t0.getTime() + 2 * DAY + 1000)), msgs.followup1)).status).toBe("sent");
  });

  it("retries connection failures later and releases the claim", async () => {
    const { msgs } = await lead();
    const mailer = fakeMailer();
    mailer.failWith = Object.assign(new Error("connect ECONNREFUSED"), { code: "ESOCKET", command: "CONN" });
    const t = new Date();
    expect((await sendOne(ctx(mailer, t), msgs.initial)).status).toBe("retry");
    const m = await prisma.message.findUniqueOrThrow({ where: { id: msgs.initial } });
    expect(m).toMatchObject({ status: "approved", providerMessageId: null });
    expect(m.scheduledAt!.getTime()).toBe(t.getTime() + 30 * 60_000);
    expect((await planQueue(prisma, t)).find((i) => i.id === msgs.initial)?.state).toBe("waiting");
  });

  it("treats a rejected recipient as a bounce: suppresses it and reopens the lead", async () => {
    const { msgs, contact, company } = await lead({ status: "qualified" });
    const mailer = fakeMailer();
    mailer.failWith = Object.assign(new Error("550 No such user"), { code: "EENVELOPE", responseCode: 550, command: "RCPT TO" });
    expect((await sendOne(ctx(mailer), msgs.initial)).status).toBe("bounced");
    expect((await prisma.message.findUniqueOrThrow({ where: { id: msgs.initial } })).status).toBe("bounced");
    expect(await prisma.suppression.findUnique({ where: { value: contact.email! } })).toMatchObject({ reason: "bounce" });
    expect((await prisma.message.findUniqueOrThrow({ where: { id: msgs.followup1 } })).status).toBe("rejected");
    expect((await prisma.company.findUniqueOrThrow({ where: { id: company.id } })).status).toBe("qualified");
  });

  it("never re-sends when the outcome is unknown, until a person decides", async () => {
    const { msgs } = await lead();
    const mailer = fakeMailer();
    mailer.failWith = Object.assign(new Error("Connection closed"), { code: "ECONNECTION", command: "DATA" });
    expect((await sendOne(ctx(mailer), msgs.initial)).status).toBe("stuck");
    mailer.failWith = undefined;
    expect((await sendOne(ctx(mailer), msgs.initial)).status).toBe("skipped");
    expect((await planQueue(prisma)).find((i) => i.id === msgs.initial)?.state).toBe("stuck");
    expect(mailer.sent).toHaveLength(0);

    expect(await resolveStuck(prisma, msgs.initial, "sent")).toBe(true);
    expect((await prisma.message.findUniqueOrThrow({ where: { id: msgs.initial } })).status).toBe("sent");
  });

  it("stops on a login failure", async () => {
    const { msgs } = await lead();
    const mailer = fakeMailer();
    mailer.failWith = Object.assign(new Error("Invalid login"), { code: "EAUTH", responseCode: 535 });
    await expect(sendOne(ctx(mailer), msgs.initial)).rejects.toBeInstanceOf(FatalSendError);
    expect(await prisma.message.findUniqueOrThrow({ where: { id: msgs.initial } })).toMatchObject({ status: "approved", providerMessageId: null });
  });
});

describe("approval", () => {
  it("approves valid drafts and refuses the rest with a reason", async () => {
    const { msgs, company } = await lead({ approve: [] });
    const bad = await prisma.message.update({ where: { id: msgs.followup2 }, data: { body: "No footer here" } });
    const r = await approveMessages(prisma, [msgs.initial, bad.id]);
    expect(r.approved).toEqual([msgs.initial]);
    expect(r.refused[0]!.reason).toMatch(/missing required placeholders/);

    await prisma.suppression.create({ data: { kind: "domain", value: company.domain!, reason: "manual" } });
    expect((await approveMessages(prisma, [msgs.followup1])).refused[0]!.reason).toMatch(/suppressed/);
  });

  it("an edit sends an approved email back to draft", async () => {
    const { msgs } = await lead();
    const m = await prisma.message.findUniqueOrThrow({ where: { id: msgs.initial } });
    expect((await editMessage(prisma, m.id, "New subject", m.body)).ok).toBe(true);
    expect(await prisma.message.findUniqueOrThrow({ where: { id: m.id } })).toMatchObject({ status: "draft", subject: "New subject", approvedAt: null });
    expect((await editMessage(prisma, m.id, "x", "too short")).ok).toBe(false);
  });

  it("unapprove and reject only touch unsent email", async () => {
    const { msgs } = await lead();
    expect(await unapproveMessage(prisma, msgs.followup1)).toBe(true);
    await sendOne(ctx(), msgs.initial);
    expect(await unapproveMessage(prisma, msgs.initial)).toBe(false);
    expect((await rejectMessages(prisma, [msgs.initial, msgs.followup2])).rejected).toEqual([msgs.followup2]);
  });
});
