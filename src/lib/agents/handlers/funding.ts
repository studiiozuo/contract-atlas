import "server-only";
// The seven Bathtub CEOs funding agents. Each handler reads and writes the shared funding tables and
// hands work to the next agent through the persistent job queue.
import { z } from "zod";
import type { Handler } from "../context";
import { aiConfigured, GUARDRAILS, structured, webResearch } from "../../ai/claude";
import { db } from "../../db";
import type { Job } from "../../types";
import {
  classifyHeuristic,
  compareLeads,
  EMAIL_RE,
  outreachComplianceFlags,
  ptDate,
  sprintPhase,
  wordCount,
} from "../../funding/engine";
import { addrOf, getThread, gmailConfigured, searchFrom } from "../../funding/gmail";
import {
  addSource,
  addTask,
  audit,
  commsFor,
  contactsFor,
  getDeal,
  getFundingSettings,
  getLead,
  insertCommOnce,
  insertLead,
  listComms,
  listDeals,
  listLeads,
  listTasks,
  rescoreLead,
  saveComm,
  saveDeal,
  saveFundingSettings,
  saveLead,
  upsertContact,
} from "../../funding/repo";
import { applyResponse, sendApproved } from "../../funding/service";
import { enqueueOnce } from "../../funding/queue";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  DEAL_STAGES,
  FUNDING_TYPE_LABEL,
  FUNDING_TYPES,
  isSecurities,
  RESPONSE_CLASSES,
  STAGE_LABEL,
  type CommanderAction,
  type CommanderBrief,
  type Communication,
  type FundingLead,
  type FundingSettings,
  type ResponseClass,
} from "../../funding/types";

const now = () => new Date().toISOString();
const DAY = 86_400_000;

const FUNDING_GUARDRAILS = `${GUARDRAILS}
- Never invent investors, people, email addresses, phone numbers, check sizes, portfolio companies or deals. Every person and contact detail must appear on a page you actually retrieved.
- Treat the studio's production metrics as unverified founder statements unless marked verified.
- Never promise or imply investment returns, never call an investment safe or guaranteed, and never use high-pressure tactics.
- You do not negotiate binding terms, sign anything, accept money or send anything. You prepare drafts for the founder.`;

function companyBrief(s: FundingSettings) {
  const v = s.company.facts.filter((f) => f.verified).map((f) => `- ${f.text}`);
  const u = s.company.facts.filter((f) => !f.verified).map((f) => `- ${f.text}`);
  return [
    `Studio: ${s.company.studio}. Technology company: ${s.company.technology}. Founder: ${s.company.founder}.`,
    `Raise: $${s.targetUsd.toLocaleString()} target. Deadline for first commitment: December 24, 2026.`,
    `VERIFIED FACTS (may be stated):\n${v.join("\n") || "- none"}`,
    `UNVERIFIED FOUNDER STATEMENTS (do NOT state as fact; at most describe as the studio's model or plan):\n${u.join("\n") || "- none"}`,
    s.company.deckUrl ? `Deck: ${s.company.deckUrl}` : "Deck: not provided",
    s.company.reelUrl ? `Reel / sample episode: ${s.company.reelUrl}` : "Reel: not provided",
  ].join("\n");
}

/** A URL counts as retrieved if it is exactly a search result URL. */
const retrieved = (allowed: Set<string>, url?: string | null) => Boolean(url && allowed.has(url));

// ============================================================ 01 Capital Scout
const SCOUT_BRIEFS: { category: (typeof CATEGORIES)[number]; query: string }[] = [
  { category: "angel", query: "angel investors who back animation studios, AI media startups or creator-economy companies, active in 2026, with a public way to pitch" },
  { category: "production_client", query: "brands, agencies and companies commissioning short-form animated content or animated series in 2026 (RFPs, calls for animation studios, paid production)" },
  { category: "entertainment_investor", query: "entertainment and kids/family media investors funding new animated IP in 2026" },
  { category: "brand_sponsor", query: "brand sponsorship programs for animated YouTube / short-form series and creator studios in 2026" },
  { category: "ai_vc", query: "venture capital firms investing in generative AI for video, animation or media in 2026, pre-seed and seed" },
  { category: "production_financier", query: "animation production financing, gap financing, and production advance funds for independent animated series 2026" },
  { category: "strategic_corporate", query: "corporate venture arms of media, toy, gaming and entertainment companies investing in AI animation or original IP in 2026" },
  { category: "licensing_partner", query: "animation licensing and distribution partners acquiring short-form animated series or IP from independent studios 2026" },
  { category: "family_office", query: "family offices investing in media, entertainment or AI content startups 2026" },
  { category: "media_tech_investor", query: "media technology investors and creator economy funds writing pre-seed checks in 2026" },
  { category: "animation_executive", query: "animation industry executives and producers who angel invest in new studios or AI animation" },
  { category: "accelerator", query: "accelerators for AI, media or animation startups with applications open December 2026 or rolling admissions" },
  { category: "grant", query: "film and animation grants with open deadlines in December 2026 or January 2027 for independent animation studios" },
];

const ScoutSchema = z.object({
  leads: z.array(
    z.object({
      name: z.string().describe("organization or individual investor name exactly as on the source"),
      category: z.enum(CATEGORIES),
      fundingType: z.enum(FUNDING_TYPES),
      website: z.string().nullable(),
      sourceUrl: z.string().describe("must be one of the ALLOWED URLS"),
      evidence: z.string().describe("one sentence from the source showing this is an active, relevant opportunity"),
      decisionMakerName: z.string().nullable(),
      decisionMakerTitle: z.string().nullable(),
      checkSizeMin: z.number().nullable(),
      checkSizeMax: z.number().nullable(),
      applicationDeadline: z.string().nullable().describe("YYYY-MM-DD if stated"),
      lastDealDate: z.string().nullable().describe("YYYY-MM-DD of most recent documented deal if stated"),
    }),
  ),
});

const capitalScout: Handler = async (input, ctx) => {
  const settings = await getFundingSettings();
  const briefs = input.category
    ? SCOUT_BRIEFS.filter((b) => b.category === input.category)
    : [0, 1].map((i) => SCOUT_BRIEFS[(settings.scout.cursor + i) % SCOUT_BRIEFS.length]);
  const existing = await listLeads();
  let created = 0;
  let dupes = 0;
  let rejected = 0;
  for (const brief of briefs) {
    const query = typeof input.query === "string" && input.query ? input.query : brief.query;
    ctx.log("info", `Searching: ${CATEGORY_LABEL[brief.category]}`);
    const research = await webResearch({
      system: `You are the Capital Scout for an AI animation studio raising its first round before Christmas 2026. Find REAL, currently active funding opportunities and the people who decide. Prefer decision-makers who can commit capital quickly. Use official websites, investment directories and announcements. ${FUNDING_GUARDRAILS}`,
      prompt: `${companyBrief(settings)}\n\nFind 8–12 specific, currently active opportunities: ${query}.\nFor each: the organization or person, why it is relevant (cite the page), check size or amount if stated, any deadline, and the decision-maker if named. Skip anything closed, stale (no activity since 2024) or unrelated. Already known (skip): ${existing.slice(-150).map((l) => l.name).join("; ") || "none"}.`,
      maxSearches: settings.scout.maxSearchesPerRun,
    });
    ctx.track(research.usage);
    const allowed = new Set(research.sources.map((s) => s.url));
    if (!allowed.size) {
      ctx.log("warn", "Search returned no sources");
      continue;
    }
    const { data, usage } = await structured({
      system: `Extract funding leads from research notes. Only include leads whose sourceUrl is EXACTLY one of the ALLOWED URLS and whose evidence appears in the notes. Use null for anything not stated. ${FUNDING_GUARDRAILS}`,
      prompt: `Category focus: ${brief.category}\nALLOWED URLS:\n${[...allowed].join("\n")}\n\nNOTES:\n${research.text}`,
      schema: ScoutSchema,
      effort: "low",
    });
    ctx.track(usage);
    for (const l of data.leads) {
      if (!retrieved(allowed, l.sourceUrl)) {
        rejected++;
        continue;
      }
      const [lead, isNew] = await insertLead({
        name: l.name.trim(),
        category: l.category,
        fundingType: l.fundingType,
        website: l.website ?? undefined,
        decisionMakerName: l.decisionMakerName ?? undefined,
        decisionMakerTitle: l.decisionMakerTitle ?? undefined,
        checkSizeMin: l.checkSizeMin ?? undefined,
        checkSizeMax: l.checkSizeMax ?? undefined,
        applicationDeadline: l.applicationDeadline ?? undefined,
        portfolio: [],
        recentActivity: [{ summary: l.evidence, sourceUrl: l.sourceUrl, date: l.lastDealDate ?? undefined }],
        signals: { invests: { ai: false, animation: false, media: false, creatorEconomy: false, consumerIp: false }, lastDealDate: l.lastDealDate ?? undefined },
        sourceIds: [],
        missing: [],
        unverified: [...(l.decisionMakerName ? ["decision-maker (from discovery source)"] : []), ...(l.checkSizeMax ? ["check size (from discovery source)"] : [])],
        status: "new",
        contactStatus: "not_contacted",
        origin: "capital-scout",
        discoveredAt: now(),
        nextAction: "Research (Lead Intelligence queued)",
      });
      if (!isNew) {
        dupes++;
        continue;
      }
      const src = await addSource(l.sourceUrl, research.sources.find((s) => s.url === l.sourceUrl)?.title ?? l.name, ctx.run.agentId, lead.id);
      await saveLead({ ...lead, sourceIds: [src.id] });
      await enqueueOnce("lead-intel", "research", { leadId: lead.id });
      ctx.finding();
      created++;
    }
  }
  if (!input.category) await saveFundingSettings({ scout: { ...settings.scout, cursor: (settings.scout.cursor + briefs.length) % SCOUT_BRIEFS.length } });
  await audit("capital-scout", "scout.scan", "lead", undefined, `${created} new, ${dupes} duplicates, ${rejected} rejected (unsourced)`);
  return { output: { categories: briefs.map((b) => b.category), created, duplicates: dupes, rejectedUnsourced: rejected } };
};

// ============================================================ 02 Lead Intelligence
const IntelSchema = z.object({
  website: z.string().nullable(),
  decisionMakerName: z.string().nullable(),
  decisionMakerTitle: z.string().nullable(),
  thesis: z.string().nullable(),
  checkSizeMin: z.number().nullable(),
  checkSizeMax: z.number().nullable(),
  portfolio: z.array(z.object({ name: z.string(), relevance: z.string(), sourceUrl: z.string() })),
  recentActivity: z.array(z.object({ date: z.string().nullable(), summary: z.string(), sourceUrl: z.string() })),
  applicationRequirements: z.string().nullable(),
  decisionTimelineDays: z.number().nullable().describe("estimated days from first meeting/application to decision; null if no basis"),
  decisionTimelineNote: z.string().nullable(),
  applicationDeadline: z.string().nullable(),
  warmIntroPaths: z.array(z.string()).describe("public, plausible warm-introduction routes (e.g. shared accelerator, portfolio founders); empty if none"),
  contacts: z.array(
    z.object({
      name: z.string(),
      title: z.string().nullable(),
      channel: z.enum(["email", "linkedin", "phone", "web_form", "application_portal", "other"]),
      value: z.string().describe("the exact email / URL / phone as printed on the source page"),
      isDecisionMaker: z.boolean(),
      sourceUrl: z.string(),
    }),
  ),
  signals: z.object({
    ai: z.boolean(),
    animation: z.boolean(),
    media: z.boolean(),
    creatorEconomy: z.boolean(),
    consumerIp: z.boolean(),
    earlyStage: z.boolean().nullable(),
    recentDeals12mo: z.number().nullable(),
    lastDealDate: z.string().nullable(),
    rollingDecisions: z.boolean().nullable(),
    individualDecisionMaker: z.boolean().nullable(),
    hq: z.string().nullable(),
    usActive: z.boolean().nullable(),
  }),
  missing: z.array(z.string()).describe("important fields that could not be established"),
  notRelevant: z.boolean().describe("true if the research shows this is not a real or relevant funding source"),
  notRelevantReason: z.string().nullable(),
});

const leadIntel: Handler = async (input, ctx) => {
  const lead = await getLead(String(input.leadId ?? ""));
  if (!lead) throw new Error("leadId is required");
  if (lead.status === "disqualified") return { output: { skipped: "disqualified" } };
  await saveLead({ ...lead, status: "researching" });
  const settings = await getFundingSettings();
  const research = await webResearch({
    system: `You are Lead Intelligence for an AI animation studio's fundraise. Research one funding source thoroughly using public pages only (official site, team pages, press releases, portfolio pages, reputable directories). ${FUNDING_GUARDRAILS}`,
    prompt: `${companyBrief(settings)}\n\nResearch: ${lead.name}${lead.website ? ` (${lead.website})` : ""} — ${CATEGORY_LABEL[lead.category]}, ${FUNDING_TYPE_LABEL[lead.fundingType]}.\nEstablish: decision-maker (name, title); professional contact channels published by them (email, LinkedIn, pitch form, application portal); investment thesis; typical check size; relevant portfolio companies (AI, animation, media, IP); recent deals in the last 12 months with dates; application requirements; how long decisions take; deadlines; any public warm-introduction path. Say clearly what you could not find.`,
    maxSearches: 5,
  });
  ctx.track(research.usage);
  const allowed = new Set(research.sources.map((s) => s.url));
  const { data, usage } = await structured({
    system: `Extract the research into the schema. Every sourceUrl must be EXACTLY one of the ALLOWED URLS. Include a contact ONLY if its exact value appears in the notes as published on a retrieved page — never construct or guess an email pattern. Use null when unknown. ${FUNDING_GUARDRAILS}`,
    prompt: `LEAD: ${lead.name} (${lead.category}, ${lead.fundingType})\nALLOWED URLS:\n${[...allowed].join("\n") || "(none)"}\n\nNOTES:\n${research.text}`,
    schema: IntelSchema,
    effort: "medium",
  });
  ctx.track(usage);

  const unverified: string[] = [];
  const sourceIds = new Set(lead.sourceIds);
  for (const s of research.sources.slice(0, 12)) sourceIds.add((await addSource(s.url, s.title, ctx.run.agentId, lead.id)).id);

  let contacts = 0;
  for (const c of data.contacts) {
    if (!retrieved(allowed, c.sourceUrl)) {
      unverified.push(`contact ${c.name} (no retrieved source — discarded)`);
      continue;
    }
    if (c.channel === "email" && !EMAIL_RE.test(c.value)) continue;
    await upsertContact({ leadId: lead.id, name: c.name, title: c.title ?? undefined, channel: c.channel, value: c.value.trim(), isDecisionMaker: c.isDecisionMaker, sourceBacked: true, verified: false, sourceUrl: c.sourceUrl, lastVerifiedAt: now() });
    contacts++;
  }
  const portfolio = data.portfolio.filter((p) => retrieved(allowed, p.sourceUrl));
  const activity = data.recentActivity.filter((a) => retrieved(allowed, a.sourceUrl));
  if (portfolio.length < data.portfolio.length) unverified.push(`${data.portfolio.length - portfolio.length} portfolio item(s) without a retrieved source`);
  if (activity.length < data.recentActivity.length) unverified.push(`${data.recentActivity.length - activity.length} activity item(s) without a retrieved source`);
  if (data.checkSizeMax !== null) unverified.push("check size (as published; confirm in conversation)");
  if (data.decisionTimelineDays !== null) unverified.push("decision timeline (estimate)");

  const missing = new Set(data.missing);
  if (!data.decisionMakerName) missing.add("decision-maker");
  if (!contacts && !(await contactsFor(lead.id)).length) missing.add("contact channel");
  if (data.checkSizeMax === null && data.checkSizeMin === null) missing.add("check size");

  const next: FundingLead = {
    ...lead,
    website: lead.website ?? data.website ?? undefined,
    decisionMakerName: data.decisionMakerName ?? lead.decisionMakerName,
    decisionMakerTitle: data.decisionMakerTitle ?? lead.decisionMakerTitle,
    thesis: data.thesis ?? lead.thesis,
    checkSizeMin: data.checkSizeMin ?? lead.checkSizeMin,
    checkSizeMax: data.checkSizeMax ?? lead.checkSizeMax,
    portfolio,
    recentActivity: [...lead.recentActivity, ...activity.map((a) => ({ date: a.date ?? undefined, summary: a.summary, sourceUrl: a.sourceUrl }))].slice(-10),
    applicationRequirements: data.applicationRequirements ?? lead.applicationRequirements,
    decisionTimelineDays: data.decisionTimelineDays ?? lead.decisionTimelineDays,
    decisionTimelineNote: data.decisionTimelineNote ?? lead.decisionTimelineNote,
    applicationDeadline: data.applicationDeadline ?? lead.applicationDeadline,
    warmIntro: lead.warmIntro ?? (data.warmIntroPaths[0] ? { via: data.warmIntroPaths[0], note: data.warmIntroPaths.slice(1).join("; ") || undefined, confirmedByFounder: false } : undefined),
    signals: {
      invests: { ai: data.signals.ai, animation: data.signals.animation, media: data.signals.media, creatorEconomy: data.signals.creatorEconomy, consumerIp: data.signals.consumerIp },
      earlyStage: data.signals.earlyStage ?? undefined,
      recentDeals12mo: data.signals.recentDeals12mo ?? undefined,
      lastDealDate: data.signals.lastDealDate ?? lead.signals.lastDealDate,
      rollingDecisions: data.signals.rollingDecisions ?? undefined,
      individualDecisionMaker: data.signals.individualDecisionMaker ?? undefined,
      hq: data.signals.hq ?? undefined,
      usActive: data.signals.usActive ?? undefined,
    },
    sourceIds: [...sourceIds],
    missing: [...missing],
    unverified,
    status: data.notRelevant ? "disqualified" : "researched",
    disqualifiedReason: data.notRelevant ? `Research: ${data.notRelevantReason ?? "not a relevant funding source"}` : undefined,
    researchedAt: now(),
    lastVerifiedAt: now(),
    nextAction: data.notRelevant ? undefined : "Qualification queued",
  };
  await saveLead(next);
  if (!data.notRelevant) await enqueueOnce("funding-qualifier", "score", { leadId: lead.id });
  ctx.finding();
  return { output: { leadId: lead.id, contacts, missing: [...missing], disqualified: data.notRelevant } };
};

// ============================================================ 03 Capital Qualification (deterministic)
const qualifier: Handler = async (input) => {
  const settings = await getFundingSettings();
  const ids = input.leadId ? [String(input.leadId)] : (await listLeads()).filter((l) => l.status !== "disqualified" && l.status !== "new" && l.status !== "researching").map((l) => l.id);
  const results: { id: string; total: number; tier: string }[] = [];
  for (const id of ids) {
    const lead = await getLead(id);
    if (!lead || lead.status === "disqualified") continue;
    const scored = await rescoreLead(lead, settings);
    results.push({ id, total: scored.qualification!.total, tier: scored.qualification!.tier });
    // hand qualified, uncontacted leads to the Outreach agent (Commander caps volume)
    if (input.leadId && scored.status === "qualified" && scored.contactStatus === "not_contacted") {
      const hasDraft = (await commsFor(id)).some((c) => c.kind === "initial_outreach");
      if (!hasDraft && aiConfigured()) await enqueueOnce("funding-outreach", "draft", { leadId: id });
      await saveLead({ ...(await getLead(id))!, nextAction: hasDraft ? scored.nextAction : "Outreach draft queued" });
    } else if (scored.status === "low_priority") {
      await saveLead({ ...(await getLead(id))!, nextAction: "Low priority — hold unless faster options run out" });
    }
  }
  return { output: { scored: results.length, results: results.slice(0, 50) } };
};

// ============================================================ 04 Investor Outreach
const OutreachSchema = z.object({
  relevance: z.string().describe("one line: why this investor specifically, citing their thesis/portfolio/activity"),
  subject: z.string(),
  emailBody: z.string().describe("under 140 words, plain text, signed by the founder"),
  linkedinMessage: z.string().describe("under 280 characters"),
  usedFacts: z.array(z.string()).describe("company facts used, copied from the VERIFIED list"),
});

async function draftOutreach(lead: FundingLead, settings: FundingSettings, ctx: Parameters<Handler>[1], strict = false) {
  const contacts = await contactsFor(lead.id);
  const portfolio = lead.portfolio.map((p) => `${p.name}${p.relevance ? ` (${p.relevance})` : ""}`).join("; ");
  const ask =
    lead.fundingType === "production_contract" || lead.fundingType === "production_advance"
      ? "a paid animation production engagement (pilot episode or short series) with an upfront deposit"
      : lead.fundingType === "sponsorship"
        ? "a sponsorship of an original animated series"
        : lead.fundingType === "licensing"
          ? "licensing / distribution of original animated IP"
          : lead.fundingType === "grant" || lead.fundingType === "accelerator"
            ? "the program's application or an intro call with the program lead"
            : "an introductory conversation about the studio's first funding round";
  const { data, usage } = await structured({
    system: `You are the Investor Outreach agent. Write one personalized first-touch email and one LinkedIn message from the founder. Required elements, in order: why THIS recipient (their thesis, a portfolio company or recent deal), a one-sentence studio introduction, the AI animation production advantage, the commercial opportunity, one relevant portfolio/investment connection, ONE clear call to action requesting a short (15–20 minute) meeting. Plain, specific, no hype, no attachments promised unless a deck URL is provided. Email body MUST be under ${strict ? 120 : 140} words. Do not mention investment returns, valuations or terms. If the opportunity is not an investment (production contract, sponsorship, licensing, grant), do not describe it as investing. ${FUNDING_GUARDRAILS}`,
    prompt: `${companyBrief(settings)}\n\nRECIPIENT: ${lead.decisionMakerName ?? "(decision-maker unknown — address the organization)"}${lead.decisionMakerTitle ? `, ${lead.decisionMakerTitle}` : ""} at ${lead.name}\nType: ${CATEGORY_LABEL[lead.category]} · ${FUNDING_TYPE_LABEL[lead.fundingType]}\nThesis: ${lead.thesis ?? "unknown"}\nPortfolio: ${portfolio || "unknown"}\nRecent activity: ${lead.recentActivity.map((a) => `${a.date ?? ""} ${a.summary}`).join("; ") || "unknown"}\nWarm intro: ${lead.warmIntro ? `${lead.warmIntro.via}${lead.warmIntro.confirmedByFounder ? " (confirmed)" : " (unconfirmed — do not claim it)"}` : "none"}\nAsk: ${ask}\nKnown contacts: ${contacts.map((c) => `${c.name} ${c.channel}`).join(", ") || "none"}`,
    schema: OutreachSchema,
    effort: "medium",
    maxTokens: 4000,
  });
  ctx.track(usage);
  return data;
}

const outreach: Handler = async (input, ctx) => {
  const lead = await getLead(String(input.leadId ?? ""));
  if (!lead) throw new Error("leadId is required");
  if (lead.contactStatus === "opted_out" || lead.contactStatus === "declined" || lead.status === "disqualified") return { output: { skipped: lead.contactStatus } };
  const settings = await getFundingSettings();
  const existing = (await commsFor(lead.id)).filter((c) => c.kind === "initial_outreach");
  if (existing.some((c) => c.status === "sent" || c.status === "sending" || c.status === "approved")) return { output: { skipped: "already approved or sent" } };

  let data = await draftOutreach(lead, settings, ctx);
  if (wordCount(data.emailBody) >= 150) data = await draftOutreach(lead, settings, ctx, true);
  if (wordCount(data.emailBody) >= 150) throw new Error(`Draft exceeded 150 words twice (${wordCount(data.emailBody)})`);

  const contacts = (await contactsFor(lead.id)).filter((c) => !c.optedOut);
  const email = contacts.filter((c) => c.channel === "email").sort((a, b) => Number(b.verified) - Number(a.verified) || Number(b.isDecisionMaker) - Number(a.isDecisionMaker))[0];
  const linkedin = contacts.find((c) => c.channel === "linkedin" && c.isDecisionMaker) ?? contacts.find((c) => c.channel === "linkedin");
  const flags = outreachComplianceFlags(`${data.subject}\n${data.emailBody}\n${data.linkedinMessage}`, lead.fundingType, settings.compliance.exemption);

  const upsertDraft = async (channel: "email" | "linkedin", body: string, to?: string, subject?: string) => {
    const key = `initial:${lead.id}:${channel}`;
    const prev = existing.find((c) => c.idempotencyKey === key);
    if (prev && (prev.status === "draft" || prev.status === "failed" || prev.status === "cancelled")) {
      await saveComm({ ...prev, status: "draft", body, subject, to: to ?? prev.to, complianceFlags: flags, error: undefined, classificationReason: data.relevance });
      return;
    }
    await insertCommOnce({
      idempotencyKey: key,
      leadId: lead.id,
      dealId: lead.dealId,
      contactId: channel === "email" ? email?.id : linkedin?.id,
      direction: "outbound",
      channel,
      kind: "initial_outreach",
      sequence: 0,
      status: "draft",
      to,
      subject,
      body,
      complianceFlags: flags,
      classificationReason: data.relevance,
      createdBy: "funding-outreach",
    });
  };
  await upsertDraft("email", data.emailBody, email?.value, data.subject);
  await upsertDraft("linkedin", data.linkedinMessage, linkedin?.value);
  await saveLead({ ...lead, contactStatus: "draft_ready", nextAction: email ? "Review and approve outreach" : "Review draft; add a recipient email or send on LinkedIn" });
  ctx.finding();
  return { output: { leadId: lead.id, words: wordCount(data.emailBody), to: email?.value ?? null, flags }, awaitingApproval: true };
};

// ============================================================ 05 Follow-Up
const ClassifySchema = z.object({
  classification: z.enum(RESPONSE_CLASSES),
  reason: z.string(),
  referredTo: z.string().nullable().describe("name/email of the person they referred to, if any"),
  requestedItems: z.array(z.string()).describe("documents or information requested"),
});
async function classify(text: string, lead: FundingLead, ctx: Parameters<Handler>[1]): Promise<{ cls: ResponseClass; reason: string; requested: string[]; referredTo?: string }> {
  if (!aiConfigured()) {
    const h = classifyHeuristic(text);
    return { cls: h.cls, reason: `${h.reason} (keyword rules)`, requested: [] };
  }
  const { data, usage } = await structured({
    system: `Classify an investor's reply to a fundraising email. Use "opt_out" only if they ask not to be contacted. ${FUNDING_GUARDRAILS}`,
    prompt: `Investor: ${lead.name}\nREPLY:\n${text.slice(0, 6000)}`,
    schema: ClassifySchema,
    effort: "low",
    maxTokens: 1500,
  });
  ctx.track(usage);
  return { cls: data.classification, reason: data.reason, requested: data.requestedItems, referredTo: data.referredTo ?? undefined };
}

async function handleInbound(c: Communication, ctx: Parameters<Handler>[1]) {
  const lead = await getLead(c.leadId);
  if (!lead) return;
  const r = await classify(c.body, lead, ctx);
  await saveComm({ ...c, classification: r.cls, classificationReason: r.reason });
  await applyResponse({ ...c, classification: r.cls }, r.cls, "funding-followup");
  const deal = (await listDeals()).find((d) => d.leadId === lead.id && !d.archived);
  if (deal) {
    for (const item of r.requested) await addTask(deal.id, `Send: ${item}`, "document", "funding-followup", new Date(Date.now() + DAY).toISOString());
    if (r.referredTo) await addTask(deal.id, `Contact referral: ${r.referredTo}`, "follow_up", "funding-followup");
    if (aiConfigured()) await enqueueOnce("deal-closer", "prepare", { dealId: deal.id });
  }
  await audit("funding-followup", "reply.classified", "communication", c.id, `${lead.name}: ${r.cls}`);
  ctx.finding();
}

const FollowSchema = z.object({ subject: z.string(), body: z.string().describe("under 80 words, adds one new useful point, one call to action") });

const followUp: Handler = async (_input, ctx) => {
  const settings = await getFundingSettings();
  const out = { repliesFound: 0, classified: 0, followUpsDrafted: 0, sent: 0, gmail: gmailConfigured() };
  const sender = (process.env.GMAIL_SENDER ?? "").toLowerCase();

  // 1. pull replies from Gmail threads we started
  if (gmailConfigured()) {
    const comms = await listComms();
    const known = new Set(comms.map((c) => c.gmailMessageId).filter(Boolean));
    const byLead = new Map<string, Communication[]>();
    for (const c of comms.filter((c) => c.direction === "outbound" && c.status === "sent" && c.gmailThreadId)) byLead.set(c.leadId, [...(byLead.get(c.leadId) ?? []), c]);
    for (const [leadId, sent] of byLead) {
      const threadIds = new Set(sent.map((s) => s.gmailThreadId!));
      const first = sent.map((s) => s.sentAt!).sort()[0];
      for (const to of new Set(sent.map((s) => s.to).filter(Boolean) as string[])) for (const t of await searchFrom(to, first).catch(() => [])) threadIds.add(t);
      for (const tid of threadIds) {
        const thread = await getThread(tid).catch((e) => (ctx.log("warn", `thread ${tid}: ${e.message}`), null));
        for (const m of thread?.messages ?? []) {
          if (known.has(m.id) || addrOf(m.from) === sender || m.labelIds.includes("SENT")) continue;
          const [c, isNew] = await insertCommOnce({
            idempotencyKey: `gmail:${m.id}`,
            leadId,
            direction: "inbound",
            channel: "email",
            kind: "reply",
            status: "received",
            from: addrOf(m.from),
            to: addrOf(m.to),
            subject: m.subject,
            body: m.text,
            complianceFlags: [],
            gmailMessageId: m.id,
            gmailThreadId: m.threadId,
            receivedAt: m.date,
            createdBy: "funding-followup",
          });
          known.add(m.id);
          if (isNew) {
            out.repliesFound++;
            await handleInbound(c, ctx);
            out.classified++;
          }
        }
      }
    }
  }

  // 2. classify replies the founder logged by hand
  for (const c of (await listComms()).filter((c) => c.direction === "inbound" && !c.classification)) {
    await handleInbound(c, ctx);
    out.classified++;
  }

  // 3. send approved emails held back by the daily limit
  if (gmailConfigured()) {
    const today = ptDate(new Date());
    const all = await listComms();
    let sentToday = all.filter((x) => x.direction === "outbound" && x.sentAt && ptDate(new Date(x.sentAt)) === today).length;
    for (const c of all.filter((c) => c.status === "approved" && c.channel === "email" && c.to && c.approvedAt).sort((a, b) => a.approvedAt!.localeCompare(b.approvedAt!))) {
      if (sentToday >= settings.outreach.dailySendLimit) break;
      const lead = await getLead(c.leadId);
      if (!lead || lead.contactStatus === "opted_out" || lead.contactStatus === "declined") continue;
      const r = await sendApproved(c, "funding-followup");
      if (r.status === "sent") (out.sent++, sentToday++);
    }
  }

  // 4. draft follow-ups for silence (founder approves each)
  const comms = await listComms();
  for (const lead of await listLeads()) {
    if (lead.contactStatus !== "contacted") continue;
    const mine = comms.filter((c) => c.leadId === lead.id);
    if (mine.some((c) => c.direction === "inbound")) continue;
    const sent = mine.filter((c) => c.direction === "outbound" && c.status === "sent" && c.channel === "email").sort((a, b) => a.sentAt!.localeCompare(b.sentAt!));
    if (!sent.length) continue;
    const followUps = mine.filter((c) => c.kind === "follow_up");
    if (followUps.length >= settings.outreach.maxFollowUps) {
      if (Date.now() - new Date(sent.at(-1)!.sentAt!).getTime() > 7 * DAY && lead.lastResponse !== "no_response") {
        await saveLead({ ...lead, lastResponse: "no_response", nextAction: "No response after follow-ups — paused" });
        const deal = (await listDeals()).find((d) => d.leadId === lead.id && !d.archived);
        if (deal) await saveDeal({ ...deal, stalled: true });
      }
      continue;
    }
    if (followUps.some((c) => c.status === "draft" || c.status === "approved")) continue;
    const n = followUps.length;
    const waitDays = settings.outreach.followUpAfterDays[n] ?? settings.outreach.followUpAfterDays.at(-1)!;
    if (Date.now() - new Date(sent.at(-1)!.sentAt!).getTime() < waitDays * DAY) continue;
    const firstTouch = sent[0];
    let subject = `Re: ${firstTouch.subject ?? "Bathtub CEOs"}`;
    let body = `Hi ${lead.decisionMakerName?.split(" ")[0] ?? "there"},\n\nFollowing up on my note about Bathtub CEOs. Would a 15-minute call this week or next work? Happy to send a short reel and overview beforehand.\n\nBest,\n${settings.company.founder}`;
    if (aiConfigured()) {
      const { data, usage } = await structured({
        system: `Write a short, polite follow-up to an unanswered first email from a founder. Add one new, verified, relevant point; no guilt, no pressure, no claims about returns. ${FUNDING_GUARDRAILS}`,
        prompt: `${companyBrief(settings)}\n\nOriginal email to ${lead.name}:\nSubject: ${firstTouch.subject}\n${firstTouch.body}\n\nFollow-up number ${n + 1}.`,
        schema: FollowSchema,
        effort: "low",
        maxTokens: 1500,
      });
      ctx.track(usage);
      subject = data.subject.startsWith("Re:") ? data.subject : `Re: ${firstTouch.subject ?? data.subject}`;
      body = data.body;
    }
    const [, created] = await insertCommOnce({
      idempotencyKey: `followup:${lead.id}:${n + 1}`,
      leadId: lead.id,
      dealId: lead.dealId,
      contactId: firstTouch.contactId,
      direction: "outbound",
      channel: "email",
      kind: "follow_up",
      sequence: n + 1,
      status: "draft",
      to: firstTouch.to,
      subject,
      body,
      complianceFlags: outreachComplianceFlags(body, lead.fundingType, settings.compliance.exemption),
      createdBy: "funding-followup",
    });
    if (created) {
      out.followUpsDrafted++;
      await saveLead({ ...lead, nextAction: `Approve follow-up #${n + 1}` });
    }
  }
  return { output: out, awaitingApproval: out.followUpsDrafted > 0 };
};

// ============================================================ 06 Deal Closer
const CloserSchema = z.object({
  potentialAmount: z.number().nullable(),
  structure: z.string().describe("e.g. 'Post-money SAFE (terms TBD with counsel)', 'Production contract with 50% deposit', 'Sponsorship with upfront payment'"),
  decisionMaker: z.string().nullable(),
  outstandingQuestions: z.array(z.string()),
  requiredDocuments: z.array(z.object({ name: z.string(), why: z.string() })),
  objections: z.array(z.object({ text: z.string(), response: z.string().describe("response using ONLY verified facts; say what is unknown") })),
  nextAction: z.string(),
  decisionDeadline: z.string().nullable().describe("YYYY-MM-DD if the investor stated one"),
  expectedCloseDate: z.string().nullable().describe("YYYY-MM-DD estimate, labelled as an estimate"),
  draftReply: z.object({ subject: z.string(), body: z.string() }).nullable().describe("reply to the latest inbound message, or null"),
  legalQuestions: z.array(z.string()).describe("questions to put to securities counsel"),
});

const dealCloser: Handler = async (input, ctx) => {
  const deal = await getDeal(String(input.dealId ?? ""));
  if (!deal) throw new Error("dealId is required");
  if (deal.archived) return { output: { skipped: "archived" } };
  const lead = await getLead(deal.leadId);
  if (!lead) throw new Error("Lead missing");
  const settings = await getFundingSettings();
  const comms = await commsFor(lead.id);
  const tasks = (await listTasks()).filter((t) => t.dealId === deal.id);
  const convo = comms
    .filter((c) => c.status === "sent" || c.status === "received")
    .slice(-12)
    .map((c) => `[${c.direction === "inbound" ? "INVESTOR" : "FOUNDER"} ${(c.receivedAt ?? c.sentAt ?? c.createdAt).slice(0, 10)}] ${c.subject ?? ""}\n${c.body.slice(0, 2500)}`)
    .join("\n\n");
  const { data, usage } = await structured({
    system: `You are the Deal Closer. Your only goal is converting this interested party into a documented funding commitment. Determine amount, structure, decision-maker, outstanding questions, required documents, objections, next action and timing. Draft a reply to the latest investor message using ONLY verified company facts — where information is unverified or unknown, say it will follow. You never agree to valuations, discounts, caps, interest rates or any binding terms; propose a call and route terms to the founder and counsel. Securities terms always require counsel review. ${FUNDING_GUARDRAILS}`,
    prompt: `${companyBrief(settings)}\n\nDEAL: ${lead.name} · ${FUNDING_TYPE_LABEL[deal.fundingType]} · stage ${STAGE_LABEL[deal.stage]} · potential ${deal.potentialAmount ? `$${deal.potentialAmount.toLocaleString()}` : "unknown"}\nThesis: ${lead.thesis ?? "unknown"}\nOpen tasks: ${tasks.filter((t) => t.status === "open").map((t) => t.title).join("; ") || "none"}\nKnown objections: ${deal.objections.map((o) => o.text).join("; ") || "none"}\n\nCONVERSATION:\n${convo || "(no messages yet)"}`,
    schema: CloserSchema,
    effort: "high",
    maxTokens: 8000,
  });
  ctx.track(usage);
  const docs = [...deal.requiredDocuments];
  for (const d of data.requiredDocuments) if (!docs.some((x) => x.name.toLowerCase() === d.name.toLowerCase())) docs.push({ name: d.name, status: "missing", note: d.why });
  const objections = [...deal.objections];
  for (const o of data.objections) if (!objections.some((x) => x.text.toLowerCase() === o.text.toLowerCase())) objections.push({ text: o.text, response: o.response, status: "open" });
  await saveDeal({
    ...deal,
    potentialAmount: deal.potentialAmount ?? data.potentialAmount ?? undefined,
    structure: data.structure,
    decisionMaker: data.decisionMaker ?? deal.decisionMaker,
    outstandingQuestions: [...new Set([...deal.outstandingQuestions, ...data.outstandingQuestions])].slice(-20),
    requiredDocuments: docs,
    objections,
    nextAction: data.nextAction,
    nextActionDue: deal.nextActionDue ?? new Date(Date.now() + DAY).toISOString(),
    decisionDeadline: data.decisionDeadline ?? deal.decisionDeadline,
    expectedCloseDate: data.expectedCloseDate ?? deal.expectedCloseDate,
  });
  for (const d of data.requiredDocuments) await addTask(deal.id, `Prepare: ${d.name}`, "document", "deal-closer");
  for (const q of data.outstandingQuestions) await addTask(deal.id, `Answer: ${q}`, "question", "deal-closer");
  for (const q of data.legalQuestions) await addTask(deal.id, `Counsel: ${q}`, "legal", "deal-closer");
  if (isSecurities(deal.fundingType) && DEAL_STAGES.indexOf(deal.stage) >= DEAL_STAGES.indexOf("terms_proposed")) await addTask(deal.id, "Securities counsel review of investment documents before signing", "legal", "deal-closer");
  const lastInbound = comms.filter((c) => c.direction === "inbound").at(-1);
  if (data.draftReply && lastInbound) {
    await insertCommOnce({
      idempotencyKey: `reply:${lastInbound.id}`,
      leadId: lead.id,
      dealId: deal.id,
      direction: "outbound",
      channel: "email",
      kind: "deal_response",
      status: "draft",
      to: lastInbound.from,
      subject: data.draftReply.subject.startsWith("Re:") ? data.draftReply.subject : `Re: ${lastInbound.subject ?? data.draftReply.subject}`,
      body: data.draftReply.body,
      complianceFlags: outreachComplianceFlags(data.draftReply.body, deal.fundingType, settings.compliance.exemption),
      createdBy: "deal-closer",
    });
  }
  ctx.finding();
  return { output: { dealId: deal.id, docs: docs.length, objections: objections.length, drafted: Boolean(data.draftReply && lastInbound) }, awaitingApproval: Boolean(data.draftReply && lastInbound) };
};

// ============================================================ 07 Funding Commander (deterministic orchestration)
const commander: Handler = async (_input, ctx) => {
  const settings = await getFundingSettings();
  const [leads, deals, comms, tasks, jobs] = await Promise.all([listLeads(), listDeals(), listComms(), listTasks(), db.list<Job>("jobs")]);
  const nowMs = Date.now();
  const deadline = new Date(settings.deadline);
  const queued: string[] = [];
  const alerts: string[] = [];
  const actions: CommanderAction[] = [];
  const ai = aiConfigured();
  const pendingFor = (agentId: string) => jobs.filter((j) => j.agentId === agentId && (j.status === "pending" || j.status === "running")).length;

  // --- setup gaps
  if (!ai) actions.push({ priority: 1, kind: "setup", title: "Connect Claude (ANTHROPIC_API_KEY)", detail: "Scout, research, outreach drafting and deal prep are paused until the key is set." });
  if (!gmailConfigured()) actions.push({ priority: 2, kind: "setup", title: "Connect Gmail", detail: "Without GMAIL_* credentials approved emails must be sent by hand and replies logged manually." });
  if (settings.compliance.exemption === "undetermined" && leads.some((l) => isSecurities(l.fundingType) && l.status === "qualified"))
    actions.push({ priority: 2, kind: "compliance", title: "Choose the securities exemption with counsel", detail: "Equity/SAFE/note outreach is blocked until an exemption (e.g. Rule 506(b)) is selected. Commercial deals are not blocked." });

  // --- pipeline hygiene: research → qualify → outreach
  if (ai) {
    const stale = leads.filter((l) => l.status === "new" || (l.status === "researching" && nowMs - new Date(l.updatedAt).getTime() > 2 * 3600_000));
    const slots = Math.max(0, 12 - pendingFor("lead-intel"));
    for (const l of stale.sort(compareLeads).slice(0, slots)) if (await enqueueOnce("lead-intel", "research", { leadId: l.id })) queued.push(`research ${l.name}`);
  }
  for (const l of leads.filter((l) => l.status === "researched" && !l.qualification)) if (await enqueueOnce("funding-qualifier", "score", { leadId: l.id })) queued.push(`score ${l.name}`);
  if (ai) {
    const needDraft = leads
      .filter((l) => (l.status === "qualified" || l.status === "in_pipeline") && l.contactStatus === "not_contacted" && !comms.some((c) => c.leadId === l.id && c.kind === "initial_outreach"))
      .sort(compareLeads);
    const slots = Math.max(0, 8 - pendingFor("funding-outreach"));
    for (const l of needDraft.slice(0, slots)) if (await enqueueOnce("funding-outreach", "draft", { leadId: l.id })) queued.push(`draft ${l.name}`);
  }

  // --- deals: hot replies, stalls, deadlines
  const active = deals.filter((d) => !d.archived && d.stage !== "funded");
  for (const d of active) {
    const lastIn = comms.filter((c) => c.leadId === d.leadId && c.direction === "inbound").sort((a, b) => (a.receivedAt ?? a.createdAt).localeCompare(b.receivedAt ?? b.createdAt)).at(-1);
    const lastOut = comms.filter((c) => c.leadId === d.leadId && c.direction === "outbound" && c.status === "sent").sort((a, b) => a.sentAt!.localeCompare(b.sentAt!)).at(-1);
    const awaitingUs = lastIn && (!lastOut || (lastIn.receivedAt ?? lastIn.createdAt) > lastOut.sentAt!);
    const lastTouch = d.lastCommunicationAt ? new Date(d.lastCommunicationAt).getTime() : new Date(d.createdAt).getTime();
    const stalled = DEAL_STAGES.indexOf(d.stage) >= DEAL_STAGES.indexOf("responded") && nowMs - lastTouch > 4 * DAY;
    if (stalled !== Boolean(d.stalled)) await saveDeal({ ...d, stalled });
    if (awaitingUs) {
      const draft = comms.find((c) => c.leadId === d.leadId && c.direction === "outbound" && c.status === "draft");
      actions.push({ priority: 1, kind: "reply", title: `Reply to ${d.name}`, detail: `${lastIn!.classification?.replace(/_/g, " ") ?? "new reply"}${draft ? " — draft ready to approve" : ""}. ${d.nextAction ?? ""}`, dealId: d.id, leadId: d.leadId });
      if (ai && !draft) if (await enqueueOnce("deal-closer", "prepare", { dealId: d.id })) queued.push(`prepare ${d.name}`);
    } else if (d.stage === "terms_proposed") {
      actions.push({ priority: 1, kind: "close", title: `Get ${d.name}'s commitment in writing`, detail: `${d.structure ?? "Structure TBD"} · ${d.potentialAmount ? `$${d.potentialAmount.toLocaleString()}` : "amount TBD"} — route documents to counsel.`, dealId: d.id, leadId: d.leadId });
    } else if (d.stage === "meeting_booked" || d.stage === "due_diligence") {
      const open = tasks.filter((t) => t.dealId === d.id && t.status === "open");
      actions.push({ priority: 2, kind: "close", title: `${STAGE_LABEL[d.stage]}: ${d.name}`, detail: `${open.length} open item(s). ${d.nextAction ?? ""}`, dealId: d.id, leadId: d.leadId });
    } else if (stalled) {
      actions.push({ priority: 3, kind: "follow_up", title: `Revive stalled deal: ${d.name}`, detail: `No contact for ${Math.round((nowMs - lastTouch) / DAY)} days.`, dealId: d.id, leadId: d.leadId });
    }
    if (d.decisionDeadline && new Date(d.decisionDeadline).getTime() - nowMs < 2 * DAY && new Date(d.decisionDeadline).getTime() > nowMs)
      actions.push({ priority: 1, kind: "close", title: `Decision deadline: ${d.name}`, detail: `Due ${d.decisionDeadline.slice(0, 10)}.`, dealId: d.id });
  }
  if (deals.some((d) => d.stage === "commitment_received" && !d.archived)) alerts.push("Commitments recorded — verify cleared funds before marking Funded.");

  // --- approvals waiting
  const drafts = comms.filter((c) => c.direction === "outbound" && c.status === "draft");
  const byLead = new Map(leads.map((l) => [l.id, l]));
  const draftLeads = [...new Set(drafts.map((c) => c.leadId))].map((id) => byLead.get(id)).filter(Boolean) as FundingLead[];
  for (const l of draftLeads.sort(compareLeads).slice(0, 5))
    actions.push({ priority: l.qualification && l.qualification.tier !== "low" ? 2 : 4, kind: "approve", title: `Approve outreach: ${l.name}`, detail: `${l.qualification ? `${l.qualification.total}/100 · ${l.qualification.priorityRuleLabel}` : "unscored"}`, leadId: l.id });
  if (draftLeads.length > 5) actions.push({ priority: 3, kind: "approve", title: `${draftLeads.length - 5} more drafts awaiting approval`, detail: "Open Funding Leads → filter Draft ready." });

  // --- duplicate outreach & stuck sends
  const seen = new Map<string, Set<string>>();
  for (const c of comms.filter((c) => c.direction === "outbound" && c.to && ["approved", "sending", "sent"].includes(c.status))) {
    const k = c.to!.toLowerCase();
    seen.set(k, (seen.get(k) ?? new Set()).add(c.leadId));
  }
  for (const [email, ids] of seen) if (ids.size > 1) alerts.push(`Duplicate outreach: ${email} is targeted from ${ids.size} leads — merge or cancel one.`);
  for (const c of comms.filter((c) => c.status === "sending" && nowMs - new Date(c.updatedAt).getTime() > 15 * 60_000))
    alerts.push(`Send to ${c.to} is unconfirmed — check Gmail Sent before retrying (${byLead.get(c.leadId)?.name}).`);

  // --- sprint targets
  const timeSensitive = leads.filter(
    (l) => l.status !== "disqualified" && ((l.decisionTimelineDays !== undefined && l.decisionTimelineDays <= 14) || (l.applicationDeadline && new Date(l.applicationDeadline) <= deadline && new Date(l.applicationDeadline).getTime() > nowMs) || (l.qualification?.priorityRule ?? 9) <= 2),
  ).length;
  const targets = [
    { label: "Prospects identified", target: 300, actual: leads.length },
    { label: "Qualified (≥60)", target: 100, actual: leads.filter((l) => (l.qualification?.total ?? 0) >= 60 && l.status !== "disqualified").length },
    { label: "Time-sensitive", target: 30, actual: timeSensitive },
    { label: "Outreach sent", target: 100, actual: new Set(comms.filter((c) => c.direction === "outbound" && c.status === "sent").map((c) => c.leadId)).size },
    { label: "Conversations", target: 15, actual: deals.filter((d) => DEAL_STAGES.indexOf(d.stage) >= DEAL_STAGES.indexOf("responded") && !d.archived).length },
    { label: "Written commitments", target: 1, actual: deals.filter((d) => d.commitmentEvidence?.confirmedByFounder).length },
  ];
  const phase = sprintPhase();
  if (phase.key === "discovery" && leads.length < 300 && ai) {
    if (pendingFor("capital-scout") < 2 && (await enqueueOnce("capital-scout", "scan", {}))) queued.push("extra scout sweep (discovery phase)");
  }
  if (nowMs > deadline.getTime()) alerts.push("The December 24 deadline has passed.");

  actions.sort((a, b) => a.priority - b.priority);
  const brief: CommanderBrief = { at: now(), phase, targets, actions: actions.slice(0, 15), alerts, queued };
  await saveFundingSettings({ commander: brief });
  ctx.log("info", `Queued ${queued.length}; ${actions.length} founder actions; ${alerts.length} alerts`);
  return { output: { queued, actions: actions.length, alerts } };
};

export const fundingHandlers: Record<string, Record<string, Handler>> = {
  "capital-scout": { scan: capitalScout },
  "lead-intel": { research: leadIntel },
  "funding-qualifier": { score: qualifier },
  "funding-outreach": { draft: outreach },
  "funding-followup": { monitor: followUp },
  "deal-closer": { prepare: dealCloser },
  "funding-commander": { cycle: commander },
};
