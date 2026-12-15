import { z } from "zod";
import { body, fail, handle, ok } from "@/lib/api";
import { db, newId, nowIso } from "@/lib/db";
import { complianceChecks, complianceFooter, verifiedReference } from "@/lib/engine/outreach";
import { emailConfigured, sendEmail } from "@/lib/integrations/email";
import { signToken } from "@/lib/auth";
import { loadProfile } from "@/lib/leads";
import { scheduleFollowUps } from "@/lib/agents/handlers/sales";
import { activity, getSettings, setStage } from "@/lib/services";
import type { Communication, OutreachMessage, Suppression } from "@/lib/types";

export const dynamic = "force-dynamic";

const Op = z.object({
  op: z.enum(["save", "approve", "reject", "send", "mark_sent", "recheck"]),
  subject: z.string().max(300).optional(),
  body: z.string().max(8000).optional(),
  to: z.string().max(320).optional(),
});

function appUrl(req: Request) {
  return process.env.APP_URL?.replace(/\/$/, "") ?? new URL(req.url).origin;
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const id = (await params).id;
    const m = await db.get<OutreachMessage>("outreach_messages", id);
    if (!m) return fail("Not found", 404);
    const o = await body(req, Op);
    const p = await loadProfile(m.companyId);
    if (!p) return fail("Company not found", 404);
    const [settings, suppressed] = await Promise.all([getSettings(), db.list<Suppression>("suppression_list")]);
    const contact = p.contacts.find((c) => c.id === m.contactId);
    let next: OutreachMessage = { ...m, subject: o.subject ?? m.subject, body: o.body ?? m.body, to: o.to ?? m.to };
    next.checks = complianceChecks(next, { company: p.company, contact, suppressed, settings, hasVerifiedReference: Boolean(verifiedReference({ company: p.company, contact, portfolio: [], audit: p.audit, settings, channel: m.channel })) });
    const allOk = next.checks.every((c) => c.ok);
    if (o.op === "save" || o.op === "recheck") {
      if (o.body !== undefined && m.status === "approved") next.status = "draft"; // edits need re-approval
      await db.upsert("outreach_messages", next);
      return ok(next);
    }
    if (o.op === "reject") {
      next.status = "rejected";
      await db.upsert("outreach_messages", next);
      return ok(next);
    }
    if (o.op === "approve") {
      if (!allOk) return fail(`Compliance checks failing: ${next.checks.filter((c) => !c.ok).map((c) => c.rule).join("; ")}`, 422);
      next = { ...next, status: "approved", approvedAt: nowIso() };
      await db.upsert("outreach_messages", next);
      await activity("outreach", `Outreach approved for ${p.company.name} (${m.variant}, ${m.channel})`, { companyId: m.companyId });
      return ok(next);
    }
    // send (email via Resend) or mark_sent (manual channels / manual email)
    if (next.status !== "approved") return fail("Only approved messages can be sent", 409);
    if (!allOk) return fail("Compliance re-check failed — the message was not sent", 422);
    if (o.op === "send") {
      if (m.channel !== "email") return fail("Only email can be sent from the app; send manually and use Mark sent");
      if (!emailConfigured()) return fail("RESEND_API_KEY is not configured — send manually and use Mark sent", 503);
      const token = await signToken("unsub", next.to!.toLowerCase());
      const unsubscribeUrl = `${appUrl(req)}/unsubscribe?t=${encodeURIComponent(token)}`;
      const res = await sendEmail({ from: `${settings.senderName} <${settings.senderEmail}>`, to: next.to!, replyTo: settings.replyTo || settings.senderEmail, subject: next.subject ?? "", text: next.body + complianceFooter(settings, unsubscribeUrl), unsubscribeUrl });
      next = { ...next, provider: "resend", providerId: res.id };
    }
    next = { ...next, status: "sent", sentAt: nowIso() };
    await db.upsert("outreach_messages", next);
    // the other variants for this company are superseded
    for (const other of p.outreach.filter((x) => x.id !== m.id && (x.status === "draft" || x.status === "approved"))) await db.upsert("outreach_messages", { ...other, status: "rejected" as const, blockedReason: "Another variant was sent" });
    await db.upsert<Communication>("communication_history", { id: newId("cm_"), companyId: m.companyId, contactId: m.contactId, direction: "outbound", channel: m.channel, summary: `${m.variant} outreach sent${next.subject ? `: ${next.subject}` : ""}`, outcome: "sent", at: nowIso() });
    await setStage(m.companyId, "contacted", { onlyForward: true });
    await scheduleFollowUps(m.companyId);
    await activity("outreach", `Outreach sent to ${p.company.name} via ${m.channel}`, { companyId: m.companyId });
    return ok(next);
  });
}
