import { randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import type { PrismaClient } from "@sp/db";
import type { MailConfig, TransportConfig } from "./config.js";
import { planQueue, sentToday } from "./queue.js";
import { describeWindow, inWindow, parseWindow } from "./window.js";
import { renderMessage, type Identity } from "./render.js";
import { unsubscribeUrl } from "./unsubscribe.js";

export type OutgoingMail = {
  from: { name: string; address: string };
  to: string;
  subject: string;
  text: string;
  messageId: string;
  inReplyTo?: string;
  references?: string[];
  headers: Record<string, string>;
};
export type Mailer = { sendMail(mail: OutgoingMail): Promise<unknown> };

export function createMailer(t: TransportConfig): Mailer {
  const transport =
    t.kind === "smtp"
      ? nodemailer.createTransport({ host: t.host, port: t.port, secure: t.secure, auth: { user: t.user, pass: t.pass } })
      : nodemailer.createTransport({
          service: "gmail",
          auth: { type: "OAuth2", user: t.user, clientId: t.clientId, clientSecret: t.clientSecret, refreshToken: t.refreshToken },
        });
  return { sendMail: (m) => transport.sendMail(m) };
}

/** Our Message-IDs carry the Message row id, so replies and bounces can be matched back to it. */
export function makeMessageId(rowId: string, senderEmail: string): string {
  const domain = senderEmail.split("@")[1] ?? "localhost";
  return `<sp.${rowId}.${randomBytes(6).toString("hex")}@${domain}>`;
}
export const OUR_ID_RE = /<?sp\.([a-z0-9]{8,40})\.[0-9a-f]{12}@[^>\s]+>?/gi;

export type SendCtx = { prisma: PrismaClient; mailer: Mailer; mail: MailConfig; now?: () => Date };
export type SendOutcome =
  | { status: "sent"; messageId: string }
  | { status: "bounced"; error: string }
  | { status: "retry"; error: string }
  | { status: "stuck"; error: string }
  | { status: "skipped"; reason: string };

/** Errors that mean the mail setup itself is broken; the worker stops on these. */
export class FatalSendError extends Error {}

const SAFE_TO_RETRY_COMMANDS = /^(CONN|EHLO|HELO|STARTTLS|AUTH|MAIL FROM|RCPT TO)/i;

export async function identityFor(prisma: PrismaClient): Promise<Identity | null> {
  const s = await prisma.settings.findUnique({ where: { id: "default" } });
  return s && { studioName: s.studioName, senderName: s.senderName, senderEmail: s.senderEmail, postalAddress: s.postalAddress, portfolioUrl: s.portfolioUrl };
}

/** Send one approved email, after re-checking everything. Never sends anything that isn't approved. */
export async function sendOne(ctx: SendCtx, id: string): Promise<SendOutcome> {
  const { prisma } = ctx;
  const now = ctx.now?.() ?? new Date();
  const settings = await prisma.settings.findUnique({ where: { id: "default" } });
  if (!settings) return { status: "skipped", reason: "Settings are missing" };
  if ((await sentToday(prisma, now)) >= settings.dailySendCap) return { status: "skipped", reason: "Daily cap reached" };
  const win = parseWindow(settings.sendWindow);
  if (!inWindow(win, now)) return { status: "skipped", reason: `Outside send hours (${describeWindow(win)})` };

  const item = (await planQueue(prisma, now)).find((i) => i.id === id);
  if (!item || item.state !== "ready") return { status: "skipped", reason: item?.reason ?? "Not approved" };

  const m = await prisma.message.findUniqueOrThrow({ where: { id }, include: { contact: true } });
  const identity = (await identityFor(prisma))!;
  const unsub = unsubscribeUrl({ publicBaseUrl: ctx.mail.publicBaseUrl, secret: ctx.mail.unsubscribeSecret, senderEmail: identity.senderEmail }, m.id);
  const r = renderMessage(m, identity, unsub);
  if (r.problems.length) {
    await prisma.message.update({ where: { id }, data: { error: r.problems.join("; ") } });
    return { status: "skipped", reason: r.problems.join("; ") };
  }
  const to = m.contact!.email!;

  // Thread follow-ups under the earlier emails.
  const earlier = m.type === "initial" ? [] : await prisma.message.findMany({
    where: { companyId: m.companyId, contactId: m.contactId, status: "sent", providerMessageId: { not: null }, type: { not: m.type } },
    orderBy: { sentAt: "asc" },
    select: { providerMessageId: true },
  });
  const refs = earlier.map((e) => e.providerMessageId!);

  const messageId = makeMessageId(m.id, identity.senderEmail);
  // Claim the row first. A second worker, or a crash mid-send, can never send it twice.
  const claim = await prisma.message.updateMany({ where: { id, status: "approved", providerMessageId: null }, data: { providerMessageId: messageId } });
  if (claim.count !== 1) return { status: "skipped", reason: "Already being sent" };

  const listUnsub = [unsub.startsWith("http") ? `<${unsub}>` : null, `<mailto:${identity.senderEmail}?subject=unsubscribe>`].filter(Boolean).join(", ");
  const headers: Record<string, string> = { "List-Unsubscribe": listUnsub };
  if (unsub.startsWith("https://")) headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";

  try {
    await ctx.mailer.sendMail({
      from: { name: identity.senderName, address: identity.senderEmail },
      to,
      subject: r.subject,
      text: r.text,
      messageId,
      ...(refs.length ? { inReplyTo: refs.at(-1), references: refs } : {}),
      headers,
    });
  } catch (e) {
    const err = e as { code?: string; responseCode?: number; command?: string; message?: string; rejected?: string[] };
    const msg = `${err.code ?? "ERROR"}${err.responseCode ? ` ${err.responseCode}` : ""}: ${err.message ?? String(e)}`.slice(0, 500);
    if (err.code === "EAUTH" || err.code === "EOAUTH2") {
      await prisma.message.update({ where: { id }, data: { providerMessageId: null, error: msg } });
      throw new FatalSendError(`Mail login failed: ${msg}`);
    }
    const recipientRejected = err.code === "EENVELOPE" && (err.responseCode ?? 0) >= 500 && /RCPT/i.test(err.command ?? "RCPT");
    if (recipientRejected) {
      await markBounced(prisma, id, msg);
      return { status: "bounced", error: msg };
    }
    if (SAFE_TO_RETRY_COMMANDS.test(err.command ?? "CONN") && !/DATA/i.test(err.command ?? "")) {
      await prisma.message.update({
        where: { id },
        data: { providerMessageId: null, error: msg, scheduledAt: new Date(now.getTime() + 30 * 60_000) },
      });
      return { status: "retry", error: msg };
    }
    // Failed during or after the message data: it may have been delivered. Leave it for a person.
    await prisma.message.update({ where: { id }, data: { error: `Outcome unknown: ${msg}` } });
    return { status: "stuck", error: msg };
  }

  await prisma.$transaction([
    prisma.message.update({ where: { id }, data: { status: "sent", sentAt: now, error: null } }),
    ...(m.type === "initial"
      ? [prisma.company.updateMany({ where: { id: m.companyId, status: "qualified" }, data: { status: "contacted", statusReason: null } })]
      : []),
    prisma.leadEvent.create({ data: { companyId: m.companyId, kind: "sent", detail: `${m.type} sent to ${to}`, data: { messageId: m.id } } }),
  ]);
  return { status: "sent", messageId };
}

/** A hard bounce: mark the email, suppress the address, and put the lead back to qualified. */
export async function markBounced(prisma: PrismaClient, id: string, detail: string) {
  const m = await prisma.message.findUnique({ where: { id }, include: { contact: true } });
  if (!m) return;
  const email = m.contact?.email?.toLowerCase();
  await prisma.$transaction([
    prisma.message.update({ where: { id }, data: { status: "bounced", error: detail.slice(0, 500) } }),
    // Unsent follow-ups to the same address can't be delivered either.
    prisma.message.updateMany({
      where: { companyId: m.companyId, contactId: m.contactId, status: { in: ["draft", "approved"] } },
      data: { status: "rejected", error: "Earlier email bounced" },
    }),
    ...(email
      ? [prisma.suppression.upsert({ where: { value: email }, update: {}, create: { kind: "email", value: email, reason: "bounce" } })]
      : []),
    prisma.company.updateMany({
      where: { id: m.companyId, status: "contacted" },
      data: { status: "qualified", statusReason: `Email to ${email ?? "contact"} bounced; find another contact` },
    }),
    prisma.leadEvent.create({ data: { companyId: m.companyId, kind: "bounced", detail: `${m.type} to ${email ?? "?"} bounced: ${detail.slice(0, 200)}` } }),
  ]);
}
