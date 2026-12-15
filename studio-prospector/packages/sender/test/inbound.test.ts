import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@sp/db";
import { checkInbox, type InboxSource } from "../src/inbox.js";
import { freshText, processInbound } from "../src/inbound.js";
import { sendOne } from "../src/send.js";
import { fakeMailer, lead, MAIL, resetDb } from "./helpers.js";

beforeEach(() => resetDb());

let k = 0;
function mail(o: { from: string; subject: string; body: string; inReplyTo?: string; headers?: Record<string, string>; messageId?: string }) {
  const h = {
    "Message-ID": o.messageId ?? `<in-${++k}@their.com>`,
    From: o.from,
    To: "sam@framestudio.com",
    Subject: o.subject,
    Date: new Date().toUTCString(),
    ...(o.inReplyTo ? { "In-Reply-To": o.inReplyTo, References: o.inReplyTo } : {}),
    ...o.headers,
  };
  return `${Object.entries(h).map(([a, b]) => `${a}: ${b}`).join("\r\n")}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${o.body}\r\n`;
}

function dsn(ourMessageId: string, action: "failed" | "delayed") {
  return [
    `Message-ID: <dsn-${++k}@mx.their.com>`,
    "From: Mail Delivery Subsystem <MAILER-DAEMON@mx.their.com>",
    "To: sam@framestudio.com",
    "Subject: Undelivered Mail Returned to Sender",
    'Content-Type: multipart/report; report-type=delivery-status; boundary="B"',
    "",
    "--B",
    "Content-Type: text/plain",
    "",
    "Delivery failed.",
    "--B",
    "Content-Type: message/delivery-status",
    "",
    "Final-Recipient: rfc822; ana@acme1.com",
    `Action: ${action}`,
    `Status: ${action === "failed" ? "5.1.1" : "4.4.1"}`,
    "--B",
    "Content-Type: text/rfc822-headers",
    "",
    `Message-ID: ${ourMessageId}`,
    "Subject: An idea for Frame Studio",
    "--B--",
    "",
  ].join("\r\n");
}

async function sentLead() {
  const l = await lead();
  const mailer = fakeMailer();
  await sendOne({ prisma, mailer, mail: MAIL }, l.msgs.initial);
  return { ...l, ourId: mailer.sent[0]!.messageId };
}

describe("processInbound", () => {
  it("a reply stops follow-ups and moves the lead to replied", async () => {
    const l = await sentLead();
    const r = await processInbound(prisma, mail({
      from: `Ana <${l.contact.email}>`, subject: "Re: An idea", inReplyTo: l.ourId,
      body: "Sounds interesting, can we talk Thursday?\n\nOn Mon, Sam wrote:\n> Hi Ana,\n> unsubscribe",
    }));
    expect(r.kind).toBe("reply");
    expect((await prisma.company.findUniqueOrThrow({ where: { id: l.company.id } })).status).toBe("replied");
    expect((await prisma.message.findUniqueOrThrow({ where: { id: l.msgs.initial } })).status).toBe("replied");
    expect((await prisma.message.findUniqueOrThrow({ where: { id: l.msgs.followup1 } })).status).toBe("rejected");
    const stored = await prisma.inboundMail.findFirstOrThrow();
    expect(stored.snippet).toBe("Sounds interesting, can we talk Thursday?");
  });

  it("matches a reply by sender address when the headers were dropped", async () => {
    const l = await sentLead();
    expect((await processInbound(prisma, mail({ from: l.contact.email!, subject: "hello", body: "Yes please" }))).kind).toBe("reply");
  });

  it("an unsubscribe reply suppresses the address and closes the lead", async () => {
    const l = await sentLead();
    const r = await processInbound(prisma, mail({ from: l.contact.email!, subject: "Re: An idea", inReplyTo: l.ourId, body: "Please remove me from your list." }));
    expect(r.kind).toBe("unsubscribe");
    expect(await prisma.suppression.findUnique({ where: { value: l.contact.email! } })).toMatchObject({ reason: "unsubscribe" });
    expect(await prisma.company.findUniqueOrThrow({ where: { id: l.company.id } })).toMatchObject({ status: "lost", statusReason: "Unsubscribed" });
    expect(await prisma.message.count({ where: { companyId: l.company.id, status: "approved" } })).toBe(0);
  });

  it("the mailto: form works even from another address", async () => {
    await sentLead();
    const r = await processInbound(prisma, mail({ from: "ana.personal@acme1.com", subject: "unsubscribe", body: "" }));
    expect(r.kind).toBe("unsubscribe");
    expect(await prisma.suppression.findUnique({ where: { value: "ana.personal@acme1.com" } })).not.toBeNull();
  });

  it("an out-of-office doesn't stop follow-ups", async () => {
    const l = await sentLead();
    const r = await processInbound(prisma, mail({ from: l.contact.email!, subject: "Out of office", inReplyTo: l.ourId, body: "Back Monday", headers: { "Auto-Submitted": "auto-replied" } }));
    expect(r.kind).toBe("auto_reply");
    expect((await prisma.company.findUniqueOrThrow({ where: { id: l.company.id } })).status).toBe("contacted");
    expect((await prisma.message.findUniqueOrThrow({ where: { id: l.msgs.followup1 } })).status).toBe("approved");
  });

  it("a hard bounce marks the email and suppresses the address; a delay doesn't", async () => {
    const l = await sentLead();
    expect((await processInbound(prisma, dsn(l.ourId, "delayed"))).kind).toBe("ignored");
    expect((await prisma.message.findUniqueOrThrow({ where: { id: l.msgs.initial } })).status).toBe("sent");
    expect((await processInbound(prisma, dsn(l.ourId, "failed"))).kind).toBe("bounce");
    expect((await prisma.message.findUniqueOrThrow({ where: { id: l.msgs.initial } })).status).toBe("bounced");
    expect(await prisma.suppression.findUnique({ where: { value: l.contact.email! } })).toMatchObject({ reason: "bounce" });
  });

  it("ignores and doesn't store unrelated mail, including newsletters", async () => {
    await sentLead();
    expect((await processInbound(prisma, mail({ from: "friend@else.com", subject: "Lunch?", body: "Free Friday?" }))).kind).toBe("ignored");
    expect((await processInbound(prisma, mail({ from: "news@shop.com", subject: "Unsubscribe", body: "Deals!", headers: { "List-Unsubscribe": "<https://shop.com/u>" } }))).kind).toBe("ignored");
    expect(await prisma.inboundMail.count()).toBe(0);
    expect(await prisma.suppression.count()).toBe(0);
  });

  it("processes a message once", async () => {
    const l = await sentLead();
    const raw = mail({ from: l.contact.email!, subject: "Re", inReplyTo: l.ourId, body: "Yes", messageId: "<same@their.com>" });
    expect((await processInbound(prisma, raw)).kind).toBe("reply");
    expect((await processInbound(prisma, raw)).kind).toBe("ignored");
  });

  it("freshText drops the quoted thread", () => {
    expect(freshText("Thanks!\r\n\r\nOn Tue, Sam wrote:\r\n> earlier")).toBe("Thanks!");
    expect(freshText("Sure\n-----Original Message-----\nFrom: Sam")).toBe("Sure");
  });
});

describe("checkInbox", () => {
  it("reads only new UIDs and starts over when UIDVALIDITY changes", async () => {
    const l = await sentLead();
    const box = [{ uid: 5, source: Buffer.from(mail({ from: l.contact.email!, subject: "Re", inReplyTo: l.ourId, body: "Yes" })) }];
    const calls: unknown[] = [];
    const source: InboxSource = {
      async fetch(o) {
        calls.push(o);
        const msgs = o.afterUid === null ? box : box.filter((m) => m.uid > o.afterUid!);
        return { uidValidity: "42", messages: msgs, maxUid: 5 };
      },
    };
    expect((await checkInbox(prisma, source)).map((r) => r.kind)).toEqual(["reply"]);
    expect(await checkInbox(prisma, source)).toEqual([]);
    expect(calls[1]).toMatchObject({ afterUid: 5, uidValidity: "42" });
    const st = await prisma.senderState.findUniqueOrThrow({ where: { id: "default" } });
    expect(st.lastInboxCheckAt).not.toBeNull();
  });
});
