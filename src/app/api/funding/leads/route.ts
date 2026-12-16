import { z } from "zod";
import { body, ok } from "@/lib/api";
import { aiConfigured } from "@/lib/ai/claude";
import { EMAIL_RE } from "@/lib/funding/engine";
import { kick } from "@/lib/funding/heartbeat";
import { guarded } from "@/lib/funding/http";
import { enqueueOnce } from "@/lib/funding/queue";
import { audit, insertLead, rescoreLead, upsertContact } from "@/lib/funding/repo";
import { CATEGORIES, FUNDING_TYPES } from "@/lib/funding/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// The founder adds a lead they know about (warm introductions are the fastest path to capital).
const NewLead = z.object({
  name: z.string().trim().min(2).max(200),
  category: z.enum(CATEGORIES),
  fundingType: z.enum(FUNDING_TYPES),
  website: z.string().trim().max(300).optional(),
  decisionMakerName: z.string().trim().max(200).optional(),
  decisionMakerTitle: z.string().trim().max(200).optional(),
  email: z.string().trim().max(200).optional(),
  linkedin: z.string().trim().max(300).optional(),
  warmIntroVia: z.string().trim().max(300).optional(),
  checkSizeMin: z.number().nonnegative().optional(),
  checkSizeMax: z.number().nonnegative().optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const b = await body(req, NewLead);
    if (b.email && !EMAIL_RE.test(b.email)) throw new Error("Invalid email");
    const at = new Date().toISOString();
    const [lead, created] = await insertLead({
      name: b.name,
      category: b.category,
      fundingType: b.fundingType,
      website: b.website || undefined,
      decisionMakerName: b.decisionMakerName || undefined,
      decisionMakerTitle: b.decisionMakerTitle || undefined,
      checkSizeMin: b.checkSizeMin,
      checkSizeMax: b.checkSizeMax,
      thesis: b.notes || undefined,
      warmIntro: b.warmIntroVia ? { via: b.warmIntroVia, confirmedByFounder: true } : undefined,
      portfolio: [],
      recentActivity: [],
      signals: { invests: { ai: false, animation: false, media: false, creatorEconomy: false, consumerIp: false }, individualDecisionMaker: b.category === "angel" ? true : undefined },
      sourceIds: [],
      missing: [],
      unverified: [],
      status: aiConfigured() ? "new" : "researched",
      contactStatus: "not_contacted",
      origin: "founder",
      discoveredAt: at,
      nextAction: aiConfigured() ? "Research (Lead Intelligence queued)" : "Scored from founder input",
    });
    if (!created) return ok({ lead, duplicate: true }, 200);
    const who = b.decisionMakerName || b.name;
    if (b.email) await upsertContact({ leadId: lead.id, name: who, title: b.decisionMakerTitle, channel: "email", value: b.email, isDecisionMaker: true, sourceBacked: false, verified: true, lastVerifiedAt: at });
    if (b.linkedin) await upsertContact({ leadId: lead.id, name: who, title: b.decisionMakerTitle, channel: "linkedin", value: b.linkedin, isDecisionMaker: true, sourceBacked: false, verified: true, lastVerifiedAt: at });
    await audit("founder", "lead.create", "lead", lead.id, b.name);
    if (aiConfigured()) {
      await enqueueOnce("lead-intel", "research", { leadId: lead.id });
      kick(1);
    } else await rescoreLead(lead);
    return ok({ lead, duplicate: false }, 201);
  });
}
