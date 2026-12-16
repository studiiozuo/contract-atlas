import { z } from "zod";
import { body, ok } from "@/lib/api";
import { guarded } from "@/lib/funding/http";
import { audit, getFundingSettings, listLeads, rescoreLead, saveFundingSettings } from "@/lib/funding/repo";

export const dynamic = "force-dynamic";

const Patch = z.object({
  targetUsd: z.number().positive().max(1e9).optional(),
  deadline: z.string().refine((s) => !Number.isNaN(Date.parse(s)), "invalid date").optional(),
  exemption: z.enum(["undetermined", "rule_506b", "rule_506c", "reg_cf", "section_4a2", "not_raising_securities"]).optional(),
  counselReviewed: z.boolean().optional(),
  complianceNotes: z.string().max(3000).optional(),
  dailySendLimit: z.number().int().min(0).max(200).optional(),
  deckUrl: z.string().max(500).optional(),
  reelUrl: z.string().max(500).optional(),
  facts: z.array(z.object({ text: z.string().trim().min(3).max(500), verified: z.boolean() })).max(40).optional(),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const b = await body(req, Patch);
    const s = await getFundingSettings();
    const next = await saveFundingSettings({
      targetUsd: b.targetUsd ?? s.targetUsd,
      deadline: b.deadline ? new Date(b.deadline).toISOString() : s.deadline,
      compliance: { exemption: b.exemption ?? s.compliance.exemption, counselReviewed: b.counselReviewed ?? s.compliance.counselReviewed, notes: b.complianceNotes ?? s.compliance.notes },
      outreach: { ...s.outreach, dailySendLimit: b.dailySendLimit ?? s.outreach.dailySendLimit },
      company: { ...s.company, deckUrl: b.deckUrl ?? s.company.deckUrl, reelUrl: b.reelUrl ?? s.company.reelUrl, facts: b.facts ?? s.company.facts },
    });
    await audit("founder", "settings.update", "settings", "funding", JSON.stringify(b).slice(0, 1000));
    // target or deadline changes affect amount fit and timing
    if (b.targetUsd || b.deadline) for (const l of await listLeads()) if (l.qualification) await rescoreLead(l, next);
    return ok({ settings: next });
  });
}
