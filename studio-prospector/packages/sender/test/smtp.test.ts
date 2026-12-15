import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SMTPServer } from "smtp-server";
import { simpleParser } from "mailparser";
import { prisma } from "@sp/db";
import { createMailer, sendOne } from "../src/send.js";
import { DAY, lead, MAIL, resetDb } from "./helpers.js";

// A local SMTP server, so the real nodemailer transport is exercised end to end.
const received: { to: string[]; raw: string }[] = [];
let port = 0;
const server = new SMTPServer({
  allowInsecureAuth: true,
  onAuth(auth, _s, cb) {
    if (auth.username === "u" && auth.password === "p") return cb(null, { user: "u" });
    cb(new Error("Invalid username or password"));
  },
  disabledCommands: ["STARTTLS"],
  logger: false,
  onRcptTo(addr, _s, cb) {
    if (addr.address.startsWith("nobody@")) return cb(Object.assign(new Error("5.1.1 No such user"), { responseCode: 550 }));
    cb();
  },
  onData(stream, session, cb) {
    let raw = "";
    stream.on("data", (c) => (raw += c));
    stream.on("end", () => { received.push({ to: session.envelope.rcptTo.map((r) => r.address), raw }); cb(); });
  },
});

beforeAll(() => new Promise<void>((r) => server.listen(0, "127.0.0.1", () => { port = (server.server.address() as AddressInfo).port; r(); })));
afterAll(() => new Promise<void>((r) => server.close(() => r())));
beforeEach(async () => { received.length = 0; await resetDb(); });

const mailer = () => createMailer({ kind: "smtp", host: "127.0.0.1", port, secure: false, user: "u", pass: "p" });

describe("over real SMTP", () => {
  it("delivers plain text with the right headers, and threads the follow-up", async () => {
    const { msgs, contact } = await lead();
    const t0 = new Date();
    expect((await sendOne({ prisma, mailer: mailer(), mail: MAIL, now: () => t0 }, msgs.initial)).status).toBe("sent");
    expect((await sendOne({ prisma, mailer: mailer(), mail: MAIL, now: () => new Date(t0.getTime() + 5 * DAY) }, msgs.followup1)).status).toBe("sent");

    expect(received).toHaveLength(2);
    const first = await simpleParser(received[0]!.raw);
    const second = await simpleParser(received[1]!.raw);
    expect(received[0]!.to).toEqual([contact.email]);
    expect(first.from?.value[0]).toMatchObject({ name: "Sam Lee", address: "sam@framestudio.com" });
    expect(first.html).toBe(false);
    expect(first.text).toContain("12 Real Rd, Austin, TX 78701, USA");
    const headers = received[0]!.raw.split("\r\n\r\n")[0]!.replace(/\r\n[ \t]+/g, " "); // unfold
    expect(headers).toMatch(/^List-Unsubscribe:\s+<https:\/\/unsub\.studio\.com\/u\/[^>]+>,\s*<mailto:sam@framestudio\.com\?subject=unsubscribe>/m);
    expect(headers).toMatch(/^List-Unsubscribe-Post: List-Unsubscribe=One-Click/m);
    expect(second.inReplyTo).toBe(first.messageId);
    expect((await prisma.message.findUniqueOrThrow({ where: { id: msgs.initial } })).providerMessageId).toBe(first.messageId);
  });

  it("a recipient the server rejects with 550 becomes a bounce and is suppressed", async () => {
    const { msgs } = await lead({ email: "nobody@acme-gone.com" });
    const r = await sendOne({ prisma, mailer: mailer(), mail: MAIL }, msgs.initial);
    expect(r.status).toBe("bounced");
    expect(await prisma.suppression.findUnique({ where: { value: "nobody@acme-gone.com" } })).toMatchObject({ reason: "bounce" });
    expect(received).toHaveLength(0);
  });

  it("a wrong password stops the sender instead of retrying forever", async () => {
    const { msgs } = await lead();
    const bad = createMailer({ kind: "smtp", host: "127.0.0.1", port, secure: false, user: "u", pass: "wrong" });
    await expect(sendOne({ prisma, mailer: bad, mail: MAIL }, msgs.initial)).rejects.toThrow(/Mail login failed/);
    expect(received).toHaveLength(0);
  });

  it("a server that's down is retried later, not marked sent", async () => {
    const { msgs } = await lead();
    const dead = createMailer({ kind: "smtp", host: "127.0.0.1", port: 1, secure: false, user: "u", pass: "p" });
    expect((await sendOne({ prisma, mailer: dead, mail: MAIL }, msgs.initial)).status).toBe("retry");
    expect(await prisma.message.findUniqueOrThrow({ where: { id: msgs.initial } })).toMatchObject({ status: "approved", providerMessageId: null });
  });
});
