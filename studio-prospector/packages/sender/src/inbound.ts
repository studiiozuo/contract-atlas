// Classify mail that arrives in the sending inbox: replies, bounces, unsubscribe requests.
import { simpleParser, type ParsedMail } from "mailparser";
import type { PrismaClient } from "@sp/db";
import { markBounced, OUR_ID_RE } from "./send.js";
import { applyUnsubscribe } from "./unsubscribe.js";

export type InboundKind = "reply" | "bounce" | "unsubscribe" | "auto_reply" | "ignored";
export type InboundResult = { kind: InboundKind; detail: string };

const UNSUB_RE = /\b(unsubscribe|remove me|opt[ -]?out|take me off|stop (emailing|contacting|sending))\b/i;
const AUTO_SUBJECT_RE = /\b(out of (the )?office|automatic reply|auto[- ]?reply|autoreply|away from (the )?office|on vacation)\b/i;

/** The new text of a reply, without the quoted thread below it. */
export function freshText(text: string): string {
  const lines: string[] = [];
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^\s*>/.test(line)) break;
    if (/^On .+wrote:\s*$/i.test(line) || /^-{2,}\s*Original Message/i.test(line) || /^From: .+/i.test(line)) break;
    lines.push(line);
  }
  return lines.join("\n").trim();
}

function ourIds(s: string): string[] {
  return [...s.matchAll(OUR_ID_RE)].map((m) => m[1]!);
}

function headerText(p: ParsedMail, name: string): string {
  const v = p.headers.get(name);
  if (!v) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.join(" ");
  if (typeof v === "object" && "text" in (v as object)) return String((v as { text: string }).text);
  if (typeof v === "object" && "value" in (v as object)) return String((v as { value: unknown }).value);
  return String(v);
}

function isBounce(p: ParsedMail, raw: string): boolean {
  const from = p.from?.value[0]?.address ?? "";
  const ctype = headerText(p, "content-type");
  return /mailer-daemon|postmaster/i.test(from) || /report-type=["']?delivery-status/i.test(ctype) || /^Content-Type:\s*message\/delivery-status/im.test(raw);
}

/** Hard failure if the DSN says "Action: failed" or a 5.x.x status. Delays (4.x.x) are ignored. */
function isHardBounce(raw: string): boolean {
  if (/^Action:\s*failed/im.test(raw)) return true;
  if (/^Action:\s*(delayed|delivered|relayed|expanded)/im.test(raw)) return false;
  if (/^Status:\s*5\.\d+\.\d+/im.test(raw)) return true;
  return /\b55[0-4][ -]|5\.1\.[0-9]|user unknown|no such user|does not exist/i.test(raw);
}

function isAutoReply(p: ParsedMail): boolean {
  const auto = headerText(p, "auto-submitted").toLowerCase();
  if (auto && auto !== "no") return true;
  if (p.headers.has("x-autoreply") || p.headers.has("x-autorespond")) return true;
  if (/^(auto_reply|bulk|junk)$/i.test(headerText(p, "precedence").trim())) return true;
  return AUTO_SUBJECT_RE.test(p.subject ?? "");
}

/** Handle one raw RFC 822 message. Idempotent: a Message-ID is processed once. */
export async function processInbound(prisma: PrismaClient, raw: Buffer | string): Promise<InboundResult> {
  const src = typeof raw === "string" ? raw : raw.toString("utf8");
  const p = await simpleParser(raw);
  const inboundId = p.messageId ?? `no-id:${p.date?.toISOString() ?? ""}:${p.from?.text ?? ""}:${p.subject ?? ""}`;
  if (await prisma.inboundMail.findUnique({ where: { messageId: inboundId } })) return { kind: "ignored", detail: "Already processed" };
  const from = p.from?.value[0]?.address?.toLowerCase() ?? null;
  const receivedAt = p.date ?? new Date();

  const record = (kind: string, companyId: string | null, outboundId: string | null, snippet?: string) =>
    prisma.inboundMail.create({ data: { messageId: inboundId, kind, fromAddress: from, companyId, outboundId, snippet: snippet?.slice(0, 500) ?? null, receivedAt } });

  // 1. Bounces: find our Message-ID anywhere in the report (the returned headers carry it).
  if (isBounce(p, src)) {
    const ids = ourIds(src);
    const ours = ids.length ? await prisma.message.findFirst({ where: { id: { in: ids } } }) : null;
    if (!ours) return { kind: "ignored", detail: "Bounce for mail we didn't send" };
    if (!isHardBounce(src)) {
      await record("bounce_soft", ours.companyId, ours.id);
      return { kind: "ignored", detail: "Delivery delayed; not a bounce" };
    }
    await markBounced(prisma, ours.id, "Bounce report received");
    await record("bounce", ours.companyId, ours.id);
    return { kind: "bounce", detail: `Message ${ours.id} bounced` };
  }

  // 2. Match to an email we sent: by In-Reply-To / References, else by sender address.
  const refIds = ourIds(`${headerText(p, "in-reply-to")} ${headerText(p, "references")}`);
  let ours = refIds.length
    ? await prisma.message.findFirst({ where: { id: { in: refIds } }, orderBy: { sentAt: "desc" } })
    : null;
  if (!ours && from) {
    ours = await prisma.message.findFirst({
      where: { contact: { email: from }, status: { in: ["sent", "replied"] } },
      orderBy: { sentAt: "desc" },
    });
  }

  const fresh = freshText(p.text ?? "");
  // Matched mail: an opt-out phrase in the subject or the first lines of new text.
  // Unmatched mail (say, from another address of theirs): only the mailto: form, subject "unsubscribe",
  // and never from bulk mail, which carries its own List-Unsubscribe header.
  const wantsOut = ours
    ? UNSUB_RE.test(p.subject ?? "") || UNSUB_RE.test(fresh.split("\n").slice(0, 5).join(" "))
    : /^\s*(re:\s*)?unsubscribe\s*$/i.test(p.subject ?? "") && !/^List-Unsubscribe:/im.test(src);

  if (wantsOut && !isAutoReply(p)) {
    // Honour it even from an address we can't match: suppressing it costs nothing.
    const contact = ours?.contactId ? await prisma.contact.findUnique({ where: { id: ours.contactId } }) : null;
    const emails = [...new Set([from, contact?.email?.toLowerCase()].filter((x): x is string => !!x))];
    for (const e of emails) await applyUnsubscribe(prisma, e, "email reply");
    await record("unsubscribe", ours?.companyId ?? null, ours?.id ?? null);
    return { kind: "unsubscribe", detail: `Unsubscribed ${emails.join(", ")}` };
  }

  if (!ours) return { kind: "ignored", detail: "Not about an email we sent" };

  if (isAutoReply(p)) {
    await record("auto_reply", ours.companyId, ours.id);
    await prisma.leadEvent.create({ data: { companyId: ours.companyId, kind: "auto_reply", detail: (p.subject ?? "Automatic reply").slice(0, 200) } });
    return { kind: "auto_reply", detail: "Automatic reply; follow-ups continue" };
  }

  // 3. A real reply: stop the sequence and move the lead to "replied".
  await prisma.$transaction([
    prisma.message.update({ where: { id: ours.id }, data: { status: "replied" } }),
    prisma.message.updateMany({
      where: { companyId: ours.companyId, contactId: ours.contactId, status: { in: ["draft", "approved"] } },
      data: { status: "rejected", error: "Lead replied" },
    }),
    prisma.company.updateMany({ where: { id: ours.companyId, status: { in: ["qualified", "contacted"] } }, data: { status: "replied", statusReason: null } }),
    prisma.leadEvent.create({ data: { companyId: ours.companyId, kind: "replied", detail: (fresh || p.subject || "").slice(0, 300) } }),
  ]);
  await record("reply", ours.companyId, ours.id, fresh);
  return { kind: "reply", detail: `Reply to ${ours.type} from ${from ?? "unknown"}` };
}
