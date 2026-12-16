// Which approved emails can go out now, which are waiting, and why.
import type { PrismaClient } from "@sp/db";
import { parseWindow, startOfDayIn } from "./window.js";

const DAY = 86_400_000;
const RESERVED_TLD = /\.(example|test|invalid|localhost)$/i;

export type QueueState = "ready" | "waiting" | "blocked" | "stuck";
export type QueueItem = {
  id: string;
  companyId: string;
  companyName: string;
  type: "initial" | "followup1" | "followup2";
  subject: string;
  to: string | null;
  state: QueueState;
  reason: string | null;
  dueAt: Date | null;
};

/** Emails sent since midnight, in the send window's time zone when one is set (else the server's). */
export async function sentToday(prisma: PrismaClient, now = new Date()): Promise<number> {
  const s = await prisma.settings.findUnique({ where: { id: "default" }, select: { sendWindow: true } });
  const tz = parseWindow(s?.sendWindow)?.timeZone;
  return prisma.message.count({ where: { sentAt: { gte: startOfDayIn(now, tz) } } });
}

export function followupDays(raw: unknown): [number, number] {
  const a = Array.isArray(raw) ? raw.map(Number) : [];
  return [a[0] && a[0] > 0 ? a[0] : 4, a[1] && a[1] > 0 ? a[1] : 9];
}

/** Every approved email with its state. "ready" ones are sorted oldest-due first. */
export async function planQueue(prisma: PrismaClient, now = new Date()): Promise<QueueItem[]> {
  const settings = await prisma.settings.findUnique({ where: { id: "default" } });
  const [fu1, fu2] = followupDays(settings?.followupDays);
  const approved = await prisma.message.findMany({
    where: { status: "approved" },
    include: { company: { select: { name: true, status: true, domain: true } }, contact: { select: { email: true } } },
    orderBy: { approvedAt: "asc" },
  });
  if (!approved.length) return [];
  const threads = await prisma.message.findMany({
    where: { companyId: { in: [...new Set(approved.map((m) => m.companyId))] } },
    select: { companyId: true, contactId: true, type: true, status: true, sentAt: true },
  });
  const suppressed = new Set((await prisma.suppression.findMany({ select: { value: true } })).map((s) => s.value));

  const items = approved.map((m): QueueItem => {
    const base = {
      id: m.id, companyId: m.companyId, companyName: m.company.name, type: m.type, subject: m.subject,
      to: m.contact?.email ?? null, dueAt: null as Date | null,
    };
    const block = (reason: string): QueueItem => ({ ...base, state: "blocked", reason });
    if (m.providerMessageId) {
      return { ...base, state: "stuck", reason: "A send was started but not confirmed. Check your Sent folder, then mark it sent or retry." };
    }
    const email = m.contact?.email?.toLowerCase();
    if (!email) return block("No recipient email");
    const domain = email.split("@")[1] ?? "";
    if (RESERVED_TLD.test(domain)) return block(`${domain} is a test domain`);
    if (suppressed.has(email) || suppressed.has(domain) || (m.company.domain && suppressed.has(m.company.domain))) {
      return block("Suppressed");
    }
    const thread = threads.filter((t) => t.companyId === m.companyId && t.contactId === m.contactId);
    if (thread.some((t) => t.status === "replied")) return block("They replied");
    if (thread.some((t) => t.status === "bounced")) return block("An earlier email bounced");

    if (m.type === "initial") {
      if (m.company.status !== "qualified") return block(`Lead is ${m.company.status}`);
      const due = m.scheduledAt && m.scheduledAt > now ? m.scheduledAt : null;
      return due ? { ...base, state: "waiting", reason: "Retrying later", dueAt: due } : { ...base, state: "ready", reason: null, dueAt: m.approvedAt ?? m.createdAt };
    }

    // Follow-ups: only once the first email went out, only while the lead hasn't replied.
    const initial = thread.find((t) => t.type === "initial");
    if (!initial?.sentAt || initial.status !== "sent") {
      return { ...base, state: "waiting", reason: "Waiting for the first email to be sent" };
    }
    if (m.company.status !== "contacted") return block(`Lead is ${m.company.status}`);
    if (m.type === "followup2") {
      const f1 = thread.find((t) => t.type === "followup1");
      if (f1 && (f1.status === "draft" || f1.status === "approved")) {
        return { ...base, state: "waiting", reason: "Waiting for follow-up 1" };
      }
    }
    let due = new Date(initial.sentAt.getTime() + (m.type === "followup1" ? fu1 : fu2) * DAY);
    if (m.scheduledAt && m.scheduledAt > due) due = m.scheduledAt;
    return due > now
      ? { ...base, state: "waiting", reason: `Due ${m.type === "followup1" ? fu1 : fu2} days after the first email`, dueAt: due }
      : { ...base, state: "ready", reason: null, dueAt: due };
  });

  const rank: Record<QueueState, number> = { ready: 0, waiting: 1, stuck: 2, blocked: 3 };
  return items.sort((a, b) => rank[a.state] - rank[b.state] || (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity));
}
