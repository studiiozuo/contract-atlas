// What a person can do to an email before it goes out. Used by the dashboard.
import { draftProblems, isFreeMailDomain, type PrismaClient } from "@sp/db";
import type { MailConfig } from "./config.js";
import { renderMessage, type Rendered } from "./render.js";
import { identityFor } from "./send.js";
import { unsubscribeUrl } from "./unsubscribe.js";

export type Refusal = { id: string; reason: string };

const CLOSED = ["disqualified", "lost", "won", "replied"];

async function suppressedValue(prisma: PrismaClient, email: string, domain: string | null) {
  const values = [email, email.split("@")[1], domain].filter((v): v is string => !!v).map((v) => v.toLowerCase());
  return prisma.suppression.findFirst({ where: { value: { in: values } } });
}

/** Save a hand edit. An approved email that is edited goes back to draft and needs approving again. */
export async function editMessage(prisma: PrismaClient, id: string, subject: string, body: string) {
  const m = await prisma.message.findUnique({ where: { id } });
  if (!m) return { ok: false as const, error: "Email not found" };
  if (!["draft", "approved", "rejected"].includes(m.status) || m.providerMessageId) {
    return { ok: false as const, error: `This email is ${m.status} and can't be edited` };
  }
  const problems = draftProblems(m.type, subject, body);
  if (problems.length) return { ok: false as const, error: problems.map((p) => p.message).join("; ") };
  await prisma.$transaction([
    prisma.message.update({ where: { id }, data: { subject: subject.trim(), body: body.replace(/\r\n?/g, "\n").trim(), status: "draft", approvedAt: null, error: null } }),
    prisma.leadEvent.create({ data: { companyId: m.companyId, kind: "draft_edited", detail: `${m.type} edited${m.status === "approved" ? "; needs approving again" : ""}` } }),
  ]);
  return { ok: true as const };
}

/** Approve drafts for sending. Each one is checked again; failures are reported, not approved. */
export async function approveMessages(prisma: PrismaClient, ids: string[], now = new Date()) {
  const approved: string[] = [];
  const refused: Refusal[] = [];
  for (const id of ids) {
    const m = await prisma.message.findUnique({ where: { id }, include: { contact: true, company: true } });
    if (!m) { refused.push({ id, reason: "Not found" }); continue; }
    if (m.status !== "draft") { refused.push({ id, reason: `It's ${m.status}, not a draft` }); continue; }
    const problems = draftProblems(m.type, m.subject, m.body);
    if (problems.length) { refused.push({ id, reason: problems.map((p) => p.message).join("; ") }); continue; }
    const email = m.contact?.email;
    if (!email) { refused.push({ id, reason: "No recipient email" }); continue; }
    if (isFreeMailDomain(email.split("@")[1] ?? "")) { refused.push({ id, reason: "Consumer address; B2B only" }); continue; }
    const sup = await suppressedValue(prisma, email, m.company.domain);
    if (sup) { refused.push({ id, reason: `${sup.value} is suppressed (${sup.reason})` }); continue; }
    if (CLOSED.includes(m.company.status)) { refused.push({ id, reason: `Lead is ${m.company.status}` }); continue; }
    await prisma.$transaction([
      prisma.message.update({ where: { id }, data: { status: "approved", approvedAt: now, error: null, scheduledAt: null } }),
      prisma.leadEvent.create({ data: { companyId: m.companyId, kind: "approved", detail: `${m.type} approved` } }),
    ]);
    approved.push(id);
  }
  return { approved, refused };
}

export async function rejectMessages(prisma: PrismaClient, ids: string[]) {
  const ms = await prisma.message.findMany({ where: { id: { in: ids }, status: { in: ["draft", "approved"] }, providerMessageId: null } });
  for (const m of ms) {
    await prisma.$transaction([
      prisma.message.update({ where: { id: m.id }, data: { status: "rejected", approvedAt: null } }),
      prisma.leadEvent.create({ data: { companyId: m.companyId, kind: "rejected", detail: `${m.type} rejected` } }),
    ]);
  }
  return { rejected: ms.map((m) => m.id) };
}

/** Take an approved email back to draft before it's sent. */
export async function unapproveMessage(prisma: PrismaClient, id: string) {
  const r = await prisma.message.updateMany({ where: { id, status: "approved", providerMessageId: null }, data: { status: "draft", approvedAt: null } });
  return r.count === 1;
}

/** A send whose outcome is unknown: the person checked their Sent folder and says what happened. */
export async function resolveStuck(prisma: PrismaClient, id: string, outcome: "sent" | "retry", now = new Date()) {
  const m = await prisma.message.findUnique({ where: { id }, include: { contact: true } });
  if (!m || m.status !== "approved" || !m.providerMessageId) return false;
  if (outcome === "retry") {
    await prisma.message.update({ where: { id }, data: { providerMessageId: null, error: null } });
    return true;
  }
  await prisma.$transaction([
    prisma.message.update({ where: { id }, data: { status: "sent", sentAt: now, error: null } }),
    ...(m.type === "initial" ? [prisma.company.updateMany({ where: { id: m.companyId, status: "qualified" }, data: { status: "contacted" } })] : []),
    prisma.leadEvent.create({ data: { companyId: m.companyId, kind: "sent", detail: `${m.type} marked as sent to ${m.contact?.email ?? "?"}` } }),
  ]);
  return true;
}

/** The email as the recipient would see it, with every placeholder filled. */
export async function previewMessages(prisma: PrismaClient, mail: Pick<MailConfig, "publicBaseUrl" | "unsubscribeSecret">, ids: string[]) {
  const identity = await identityFor(prisma);
  const ms = await prisma.message.findMany({ where: { id: { in: ids } } });
  return new Map<string, Rendered>(ms.map((m): [string, Rendered] => {
    if (!identity) return [m.id, { subject: m.subject, text: m.body, problems: ["Settings are missing"] }];
    const url = unsubscribeUrl({ publicBaseUrl: mail.publicBaseUrl, secret: mail.unsubscribeSecret, senderEmail: identity.senderEmail }, m.id);
    return [m.id, renderMessage(m, identity, url)];
  }));
}
