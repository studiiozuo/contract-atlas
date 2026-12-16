import { createHash } from "node:crypto";
import { z } from "zod";
import { body, fail, ok } from "@/lib/api";
import { kick } from "@/lib/funding/heartbeat";
import { guarded } from "@/lib/funding/http";
import { enqueueOnce } from "@/lib/funding/queue";
import { audit, getLead, insertCommOnce } from "@/lib/funding/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Log a reply the founder received outside Gmail (LinkedIn, phone, another inbox). The Follow-Up
// agent classifies it and updates the lead and deal exactly as it would for a Gmail reply.
const Log = z.object({
  leadId: z.string(),
  from: z.string().trim().max(200).optional(),
  subject: z.string().trim().max(300).optional(),
  body: z.string().trim().min(1).max(10000),
  channel: z.enum(["email", "linkedin", "other"]).default("email"),
  receivedAt: z.string().optional(),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const b = await body(req, Log);
    const lead = await getLead(b.leadId);
    if (!lead) return fail("Lead not found", 404);
    const receivedAt = b.receivedAt ? new Date(b.receivedAt).toISOString() : new Date().toISOString();
    const [c, created] = await insertCommOnce({
      // same reply logged twice is one message
      idempotencyKey: `manual:${b.leadId}:${createHash("sha256").update(b.body.replace(/\s+/g, " ").trim().toLowerCase()).digest("hex").slice(0, 24)}`,
      leadId: b.leadId,
      dealId: lead.dealId,
      direction: "inbound",
      channel: b.channel,
      kind: "reply",
      status: "received",
      from: b.from?.toLowerCase(),
      subject: b.subject,
      body: b.body,
      complianceFlags: [],
      receivedAt,
      createdBy: "founder",
    });
    if (!created) return ok({ comm: c, duplicate: true });
    await audit("founder", "reply.logged", "communication", c.id, lead.name);
    await enqueueOnce("funding-followup", "monitor", {});
    kick(2);
    return ok({ comm: c }, 201);
  });
}
