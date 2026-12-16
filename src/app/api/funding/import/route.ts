import { z } from "zod";
import { body, ok } from "@/lib/api";
import { EMAIL_RE } from "@/lib/funding/engine";
import { guarded } from "@/lib/funding/http";
import { addSource, audit, getLead, insertLead, rescoreLead, saveLead, upsertContact } from "@/lib/funding/repo";
import { CATEGORIES, FUNDING_TYPES } from "@/lib/funding/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Bulk import of researched leads (e.g. from a research session). Same rules as the agents:
// every lead needs at least one source URL; contacts without a source are dropped; nothing imported
// is marked verified — the founder verifies contacts in the lead drawer.
const n = z.number().nonnegative().nullable().optional();
const s = z.string().nullable().optional();
const Url = z.string().url();
const Record = z.object({
  name: z.string().trim().min(2).max(200),
  category: z.enum(CATEGORIES),
  fundingType: z.enum(FUNDING_TYPES),
  website: s,
  decisionMakerName: s,
  decisionMakerTitle: s,
  thesis: s,
  checkSizeMin: n,
  checkSizeMax: n,
  portfolio: z.array(z.object({ name: z.string(), relevance: s, sourceUrl: s })).default([]),
  recentActivity: z.array(z.object({ date: s, summary: z.string(), sourceUrl: s })).default([]),
  applicationRequirements: s,
  decisionTimelineDays: n,
  decisionTimelineNote: s,
  applicationDeadline: s,
  contacts: z.array(z.object({ name: z.string(), title: s, channel: z.enum(["email", "linkedin", "phone", "web_form", "application_portal", "other"]), value: z.string(), isDecisionMaker: z.boolean().default(false), sourceUrl: s })).default([]),
  signals: z.object({
    ai: z.boolean().default(false), animation: z.boolean().default(false), media: z.boolean().default(false), creatorEconomy: z.boolean().default(false), consumerIp: z.boolean().default(false),
    earlyStage: z.boolean().nullable().optional(), recentDeals12mo: n, lastDealDate: s, rollingDecisions: z.boolean().nullable().optional(), individualDecisionMaker: z.boolean().nullable().optional(), hq: s, usActive: z.boolean().nullable().optional(),
  }),
  sources: z.array(z.object({ url: Url, title: z.string().default("") })).min(1),
  missing: z.array(z.string()).default([]),
  whyRelevant: s,
});
const Import = z.object({ records: z.array(z.unknown()).max(500), agent: z.string().max(60).default("research-import") });

const u = <T,>(v: T | null | undefined) => (v === null ? undefined : v);
const isoDate = (v?: string | null) => (v && !Number.isNaN(Date.parse(v)) ? v : undefined);

export async function POST(req: Request) {
  return guarded(async () => {
    const b = await body(req, Import);
    const out = { created: 0, duplicates: 0, invalid: [] as string[], contacts: 0, droppedContacts: 0 };
    const at = new Date().toISOString();
    for (const raw of b.records) {
      const p = Record.safeParse(raw);
      if (!p.success) {
        out.invalid.push(`${(raw as { name?: string })?.name ?? "?"}: ${p.error.issues[0]?.path.join(".")} ${p.error.issues[0]?.message}`);
        continue;
      }
      const r = p.data;
      const srcUrls = new Set(r.sources.map((x) => x.url));
      const sourced = (url?: string | null) => Boolean(url && (srcUrls.has(url) || Url.safeParse(url).success));
      const [lead, created] = await insertLead({
        name: r.name,
        category: r.category,
        fundingType: r.fundingType,
        website: u(r.website),
        decisionMakerName: u(r.decisionMakerName),
        decisionMakerTitle: u(r.decisionMakerTitle),
        thesis: [r.thesis, r.whyRelevant ? `Why: ${r.whyRelevant}` : null].filter(Boolean).join(" ") || undefined,
        checkSizeMin: u(r.checkSizeMin),
        checkSizeMax: u(r.checkSizeMax),
        portfolio: r.portfolio.filter((x) => sourced(x.sourceUrl)).map((x) => ({ name: x.name, relevance: u(x.relevance), sourceUrl: u(x.sourceUrl) })),
        recentActivity: r.recentActivity.filter((x) => sourced(x.sourceUrl)).map((x) => ({ date: isoDate(x.date), summary: x.summary, sourceUrl: u(x.sourceUrl) })),
        applicationRequirements: u(r.applicationRequirements),
        decisionTimelineDays: u(r.decisionTimelineDays),
        decisionTimelineNote: u(r.decisionTimelineNote),
        applicationDeadline: isoDate(r.applicationDeadline),
        signals: {
          invests: { ai: r.signals.ai, animation: r.signals.animation, media: r.signals.media, creatorEconomy: r.signals.creatorEconomy, consumerIp: r.signals.consumerIp },
          earlyStage: u(r.signals.earlyStage), recentDeals12mo: u(r.signals.recentDeals12mo), lastDealDate: isoDate(r.signals.lastDealDate),
          rollingDecisions: u(r.signals.rollingDecisions), individualDecisionMaker: u(r.signals.individualDecisionMaker), hq: u(r.signals.hq), usActive: u(r.signals.usActive),
        },
        sourceIds: [],
        missing: r.missing,
        unverified: ["contacts (from public sources; confirm before relying on them)", ...(r.checkSizeMax != null ? ["check size (as published)"] : []), ...(r.decisionTimelineDays != null ? ["decision timeline (estimate)"] : [])],
        status: "researched",
        contactStatus: "not_contacted",
        origin: "research-import",
        discoveredAt: at,
        researchedAt: at,
        lastVerifiedAt: at,
      });
      if (!created) {
        out.duplicates++;
        continue;
      }
      const ids: string[] = [];
      for (const x of r.sources) ids.push((await addSource(x.url, x.title, b.agent, lead.id)).id);
      for (const c of r.contacts) {
        if (!sourced(c.sourceUrl) || (c.channel === "email" && !EMAIL_RE.test(c.value.trim()))) {
          out.droppedContacts++;
          continue;
        }
        if (c.sourceUrl && !srcUrls.has(c.sourceUrl)) ids.push((await addSource(c.sourceUrl, `Contact source: ${c.name}`, b.agent, lead.id)).id);
        await upsertContact({ leadId: lead.id, name: c.name, title: u(c.title), channel: c.channel, value: c.value.trim(), isDecisionMaker: c.isDecisionMaker, sourceBacked: true, verified: false, sourceUrl: u(c.sourceUrl), lastVerifiedAt: at });
        out.contacts++;
      }
      await saveLead({ ...(await getLead(lead.id))!, sourceIds: ids });
      const scored = await rescoreLead((await getLead(lead.id))!);
      await saveLead({ ...scored, nextAction: scored.status === "qualified" ? "Draft outreach (needs Claude key) or write it yourself" : "Low priority — hold unless faster options run out" });
      out.created++;
    }
    await audit("founder", "leads.import", "lead", undefined, JSON.stringify({ ...out, invalid: out.invalid.length }));
    return ok(out);
  });
}
