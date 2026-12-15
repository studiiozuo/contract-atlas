import { createHmac, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@sp/db";

const sig = (secret: string, id: string) => createHmac("sha256", secret).update(`unsub:${id}`).digest("base64url").slice(0, 24);

/** Token for an unsubscribe link. Carries our Message id, never the recipient's address. */
export function signToken(secret: string, messageId: string): string {
  return `${messageId}.${sig(secret, messageId)}`;
}

export function verifyToken(secret: string, token: string): string | null {
  const m = /^([a-z0-9]{8,40})\.([A-Za-z0-9_-]{24})$/.exec(token);
  if (!m) return null;
  const want = Buffer.from(sig(secret, m[1]!));
  const got = Buffer.from(m[2]!);
  return want.length === got.length && timingSafeEqual(want, got) ? m[1]! : null;
}

/** The link that fills {{unsubscribeUrl}}: a signed https link, or a mailto: the inbox checker handles. */
export function unsubscribeUrl(
  opts: { publicBaseUrl: string | null; secret: string | null; senderEmail: string },
  messageId: string,
): string {
  if (opts.publicBaseUrl && opts.secret) return `${opts.publicBaseUrl}/u/${signToken(opts.secret, messageId)}`;
  return `mailto:${opts.senderEmail}?subject=unsubscribe`;
}

/**
 * Honour an opt-out: suppress the address, withdraw anything unsent to it, and close the lead.
 * Safe to call more than once.
 */
export async function applyUnsubscribe(prisma: PrismaClient, rawEmail: string, source: string) {
  const email = rawEmail.trim().toLowerCase();
  await prisma.suppression.upsert({
    where: { value: email },
    update: { reason: "unsubscribe" },
    create: { kind: "email", value: email, reason: "unsubscribe" },
  });
  const contacts = await prisma.contact.findMany({ where: { email }, select: { id: true, companyId: true } });
  await prisma.message.updateMany({
    where: { contactId: { in: contacts.map((c) => c.id) }, status: { in: ["draft", "approved"] } },
    data: { status: "rejected", error: "Unsubscribed" },
  });
  const companyIds = [...new Set(contacts.map((c) => c.companyId))];
  for (const companyId of companyIds) {
    const c = await prisma.company.findUnique({ where: { id: companyId }, select: { status: true } });
    if (!c) continue;
    await prisma.$transaction([
      ...(c.status === "won" ? [] : [prisma.company.update({ where: { id: companyId }, data: { status: "lost", statusReason: "Unsubscribed" } })]),
      prisma.leadEvent.create({ data: { companyId, kind: "unsubscribed", detail: `${email} opted out (${source})` } }),
    ]);
  }
  return { email, companyIds };
}
