import { z } from "zod";
import { body, fail, ok } from "@/lib/api";
import { aiConfigured } from "@/lib/ai/claude";
import { EMAIL_RE } from "@/lib/funding/engine";
import { kick } from "@/lib/funding/heartbeat";
import { guarded } from "@/lib/funding/http";
import { enqueueOnce } from "@/lib/funding/queue";
import { audit, contactsFor, ensureDeal, getLead, rescoreLead, saveLead, upsertContact } from "@/lib/funding/repo";
import { db } from "@/lib/db";
import type { InvestorContact } from "@/lib/funding/types";
import { FUNDING_TYPES } from "@/lib/funding/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("research") }),
  z.object({ action: z.literal("draft") }),
  z.object({ action: z.literal("pipeline") }),
  z.object({ action: z.literal("disqualify"), reason: z.string().trim().min(2).max(500) }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("confirmIntro"), via: z.string().trim().min(2).max(300) }),
  z.object({ action: z.literal("verifyContact"), contactId: z.string(), verified: z.boolean() }),
  z.object({ action: z.literal("addContact"), name: z.string().trim().min(1).max(200), channel: z.enum(["email", "linkedin", "phone", "web_form", "application_portal", "other"]), value: z.string().trim().min(3).max(300), isDecisionMaker: z.boolean().default(false) }),
  z.object({
    action: z.literal("update"),
    fundingType: z.enum(FUNDING_TYPES).optional(),
    checkSizeMin: z.number().nonnegative().nullable().optional(),
    checkSizeMax: z.number().nonnegative().nullable().optional(),
    decisionTimelineDays: z.number().int().nonnegative().nullable().optional(),
    nextAction: z.string().max(300).optional(),
  }),
]);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const id = (await params).id;
    const lead = await getLead(id);
    if (!lead) return fail("Lead not found", 404);
    const b = await body(req, Action);
    switch (b.action) {
      case "research":
        if (!aiConfigured()) return fail("Research needs ANTHROPIC_API_KEY", 409);
        await saveLead({ ...lead, status: lead.status === "disqualified" ? "disqualified" : "new", nextAction: "Research queued" });
        await enqueueOnce("lead-intel", "research", { leadId: id });
        kick(1);
        break;
      case "draft":
        if (!aiConfigured()) return fail("Drafting needs ANTHROPIC_API_KEY", 409);
        if (lead.contactStatus === "opted_out" || lead.contactStatus === "declined") return fail("This investor declined or opted out", 409);
        await enqueueOnce("funding-outreach", "draft", { leadId: id });
        await saveLead({ ...lead, nextAction: "Outreach draft queued" });
        kick(1);
        break;
      case "pipeline":
        if (lead.status === "disqualified") return fail("Restore the lead first", 409);
        await ensureDeal(lead, "founder");
        break;
      case "disqualify":
        await saveLead({ ...lead, status: "disqualified", disqualifiedReason: b.reason, nextAction: undefined });
        await audit("founder", "lead.disqualify", "lead", id, b.reason);
        break;
      case "restore":
        await rescoreLead({ ...lead, status: "researched", disqualifiedReason: undefined });
        break;
      case "confirmIntro":
        await rescoreLead({ ...lead, warmIntro: { via: b.via, note: lead.warmIntro?.note, confirmedByFounder: true } });
        await audit("founder", "lead.warm_intro", "lead", id, b.via);
        break;
      case "verifyContact": {
        const c = (await contactsFor(id)).find((x) => x.id === b.contactId);
        if (!c) return fail("Contact not found", 404);
        await db.upsert<InvestorContact>("investor_contacts", { ...c, verified: b.verified, lastVerifiedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
        await rescoreLead(lead);
        await audit("founder", b.verified ? "contact.verify" : "contact.unverify", "contact", c.id, c.value);
        break;
      }
      case "addContact":
        if (b.channel === "email" && !EMAIL_RE.test(b.value)) return fail("Invalid email", 400);
        await upsertContact({ leadId: id, name: b.name, channel: b.channel, value: b.value, isDecisionMaker: b.isDecisionMaker, sourceBacked: false, verified: true, lastVerifiedAt: new Date().toISOString() });
        await rescoreLead(lead);
        await audit("founder", "contact.add", "lead", id, b.value);
        break;
      case "update": {
        const next = { ...lead };
        if (b.fundingType) next.fundingType = b.fundingType;
        if (b.checkSizeMin !== undefined) next.checkSizeMin = b.checkSizeMin ?? undefined;
        if (b.checkSizeMax !== undefined) next.checkSizeMax = b.checkSizeMax ?? undefined;
        if (b.decisionTimelineDays !== undefined) next.decisionTimelineDays = b.decisionTimelineDays ?? undefined;
        if (b.nextAction !== undefined) next.nextAction = b.nextAction;
        await rescoreLead(next);
        await audit("founder", "lead.update", "lead", id);
        break;
      }
    }
    return ok({ lead: await getLead(id) });
  });
}
