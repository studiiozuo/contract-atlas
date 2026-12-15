import { prisma } from "@sp/db";
import type { MailConfig } from "../src/config.js";
import type { Mailer, OutgoingMail } from "../src/send.js";

export const MAIL: MailConfig = {
  transport: { kind: "smtp", host: "smtp.test", port: 587, secure: false, user: "u", pass: "p" },
  inbox: { kind: "password", host: "imap.test", port: 993, secure: true, user: "u", pass: "p" },
  publicBaseUrl: "https://unsub.studio.com",
  unsubscribeSecret: "0123456789abcdef0123",
  problems: [],
};

export const BODY = `Hi Ana,

Saw your launch. A 30-second animated explainer could show the product in motion.
Recent work: {{portfolioUrl}}

{{senderName}}, {{studioName}}
{{postalAddress}}
Not interested? Reply "unsubscribe" or use {{unsubscribeUrl}}`;

export async function resetDb(settings: Partial<{ dailySendCap: number; followupDays: number[] }> = {}) {
  for (const t of ["inboundMail", "senderState", "leadEvent", "message", "contact", "company", "suppression", "settings"] as const) {
    await (prisma[t] as unknown as { deleteMany(): Promise<unknown> }).deleteMany();
  }
  await prisma.settings.create({
    data: {
      studioName: "Frame Studio", portfolioUrl: "https://framestudio.com/work", senderName: "Sam Lee", senderEmail: "sam@framestudio.com",
      postalAddress: "12 Real Rd, Austin, TX 78701, USA", icp: { industries: [], sizes: [], locations: [], notes: "" },
      offer: { services: [], priceMin: 1, priceMax: 2, currency: "USD", pitch: "" }, tone: "plain",
      dailySendCap: settings.dailySendCap ?? 30, followupDays: settings.followupDays ?? [4, 9], sendSpacingSec: { min: 90, max: 420 },
    },
  });
}

let n = 0;
/** A qualified lead with a contact and the three emails, all approved unless told otherwise. */
export async function lead(opts: { email?: string; status?: "qualified" | "contacted"; approve?: ("initial" | "followup1" | "followup2")[] } = {}) {
  n++;
  const company = await prisma.company.create({ data: { name: `Acme ${n}`, domain: `acme${n}.com`, source: "test", status: opts.status ?? "qualified" } });
  const contact = await prisma.contact.create({ data: { companyId: company.id, name: "Ana", email: opts.email ?? `ana@acme${n}.com` } });
  const approve = opts.approve ?? ["initial", "followup1", "followup2"];
  const msgs: Record<string, string> = {};
  for (const type of ["initial", "followup1", "followup2"] as const) {
    const m = await prisma.message.create({
      data: {
        companyId: company.id, contactId: contact.id, type, subject: type === "initial" ? "An idea for {{studioName}}" : "Re: an idea",
        body: type === "initial" ? BODY : BODY.replace("Recent work: {{portfolioUrl}}\n", ""),
        status: approve.includes(type) ? "approved" : "draft", approvedAt: approve.includes(type) ? new Date() : null,
      },
    });
    msgs[type] = m.id;
  }
  return { company, contact, msgs: msgs as Record<"initial" | "followup1" | "followup2", string> };
}

export type FakeMailer = Mailer & { sent: OutgoingMail[]; failWith?: unknown };
export function fakeMailer(): FakeMailer {
  const m: FakeMailer = {
    sent: [],
    async sendMail(mail) {
      if (m.failWith) throw m.failWith;
      m.sent.push(mail);
      return { messageId: mail.messageId };
    },
  };
  return m;
}

export const DAY = 86_400_000;
