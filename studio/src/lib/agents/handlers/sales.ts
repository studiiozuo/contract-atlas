import "server-only";
import { z } from "zod";
import { db, newId, nowIso } from "../../db";
import type { Communication, Company, CreativeConcept, FollowUp, OutreachMessage, PortfolioProject, Proposal, Suppression } from "../../types";
import { activity, getIndustries, getSettings, setStage } from "../../services";
import { aiConfigured, structured } from "../../integrations/claude";
import { fence } from "../../security/untrusted";
import { industryProfile } from "../../defaults";
import { templateConcepts } from "../../engine/creative";
import { matchPortfolio } from "../../engine/matching";
import { lineItemsFor, proposalEconomics, usd } from "../../engine/pricing";
import { complianceChecks, templateDrafts, verifiedReference } from "../../engine/outreach";
import { loadProfile, rescore } from "../../leads";
import { pickCompanies } from "./common";
import type { Handler } from "./index";

// ================================================================== 09 Scoring
const scoreAll: Handler = async (input, ctx) => {
  const companies = typeof input.companyId === "string" ? [{ id: input.companyId }] : await db.list<Company>("companies");
  let n = 0;
  for (const c of companies) {
    if (n % 50 === 0 && (await ctx.shouldStop())) break;
    if (await rescore(c.id)) n++;
  }
  ctx.created(n);
  return { summary: `${n} leads scored` };
};

// ================================================================== 10 Creative strategy
const ConceptSchema = z.object({
  concepts: z.array(z.object({
    title: z.string(), storyline: z.string(), creativeDirection: z.string(), animationStyle: z.string(), targetAudience: z.string(), marketingObjective: z.string(),
    characters: z.array(z.object({ name: z.string(), description: z.string() })).max(5), episodes: z.number().int(), episodeSeconds: z.number().int(),
    distribution: z.string(), budgetUsd: z.number(), recurringStrategy: z.string(),
  })).length(3),
});

export async function generateConcepts(companyId: string): Promise<CreativeConcept[]> {
  const p = await loadProfile(companyId);
  if (!p) throw new Error("Company not found");
  const settings = await getSettings();
  let drafts: Omit<CreativeConcept, "id" | "companyId" | "createdAt" | "generatedBy" | "demo">[] = templateConcepts(p.company, p.audit, settings.packages);
  let by: CreativeConcept["generatedBy"] = "template";
  if (aiConfigured() && !p.company.demo) {
    const facts = [
      `Company: ${p.company.name} (${p.company.domain}) — ${p.company.industry}${p.company.city ? `, ${p.company.city}` : ""}`,
      `Description (${p.company.descriptionSource ?? "unknown"}): ${p.company.description ?? "unknown"}`,
      p.audit?.interpretation ? `Website analysis: ${JSON.stringify(p.audit.interpretation)}` : "No website analysis",
      `Video on site: ${p.audit?.hasVideo ? "yes" : "no"}; social: ${p.social.map((s) => `${s.platform}${s.postsLast30Days !== undefined ? ` ${s.postsLast30Days} posts/30d` : ""}`).join(", ") || "none"}`,
      `Funding: ${p.funding.map((f) => `${f.kind} ${f.round ?? ""} ${f.amountUsd ?? ""}`).join("; ") || "none known"}`,
      `Buying signals: ${p.signals.map((s) => `${s.classification}: ${s.title}`).join("; ") || "none"}`,
      `Competitor notes: ${p.competitors[0]?.recommendations.join("; ") ?? "none"}`,
      `Studio packages: ${settings.packages.map((x) => `${x.name} ${usd(x.priceUsd)} (${x.episodes}×${x.episodeSeconds}s)`).join(", ")}`,
    ].join("\n");
    const { data } = await structured({
      agentId: "creative",
      system: "You are the Creative Strategy director at an AI-assisted animation studio (premium 2D anime, 3D cartoon, corporate storytelling, branded series, music videos, explainers, educational animation). Write three distinct campaign concepts built on this company's actual business model, customers and gaps. No generic ideas: each concept must reference something specific from the facts. Budgets must match one of the studio packages.",
      prompt: fence("company research (compiled by the studio; website-derived text inside)", facts, 9000),
      schema: ConceptSchema,
      effort: "medium",
    });
    drafts = data.concepts;
    by = "ai";
  }
  const rows = drafts.map((d) => ({ ...d, id: newId("cc_"), companyId, createdAt: nowIso(), generatedBy: p.company.demo ? ("demo" as const) : by, demo: p.company.demo }));
  await db.upsertMany("creative_concepts", rows);
  await activity("creative", `3 ${by === "ai" ? "AI" : "template"} concepts for ${p.company.name}`, { companyId, agentId: "creative" });
  return rows;
}

const generate: Handler = async (input, ctx) => {
  const settings = await getSettings();
  const limit = input.useTargets ? settings.dailyTargets.concepts : ctx.batchSize;
  const existing = new Set((await db.list<CreativeConcept>("creative_concepts")).map((c) => c.companyId));
  const companies = await pickCompanies(input, limit, (c) => !c.demo && (c.score ?? 0) >= 80 && !existing.has(c.id));
  for (const c of companies) {
    if (await ctx.shouldStop()) break;
    await generateConcepts(c.id);
    ctx.created(3);
  }
  return { summary: `Concepts for ${companies.length} high-priority prospects` };
};

// ================================================================== 11 Portfolio matching
export async function matchFor(companyId: string) {
  const p = await loadProfile(companyId);
  if (!p) return [];
  const [projects, industries] = await Promise.all([db.list<PortfolioProject>("portfolio_projects"), getIndustries()]);
  const usable = projects.filter((x) => p.company.demo || !x.demo);
  const matches = matchPortfolio(p.company, industryProfile(p.company.industry, industries), usable, p.concepts);
  await db.upsert<Company>("companies", { ...p.company, portfolioMatches: matches.map((m) => ({ projectId: m.project.id, score: m.score, why: m.why })), updatedAt: nowIso() });
  return matches;
}

const match: Handler = async (input, ctx) => {
  const projects = await db.count("portfolio_projects");
  if (!projects) return { summary: "Portfolio is empty — add projects in the Portfolio Library" };
  const companies = await pickCompanies(input, ctx.batchSize, (c) => (c.score ?? 0) >= 60);
  let n = 0;
  for (const c of companies) if ((await matchFor(c.id)).length) n++;
  ctx.created(n);
  return { summary: `Portfolio matched for ${n} of ${companies.length} prospects` };
};

// ================================================================== 12 Proposals
const ProposalProse = z.object({ understanding: z.string(), approach: z.string(), whyNow: z.string() });

export async function createProposal(companyId: string, opts: { packageId?: string; conceptId?: string } = {}): Promise<Proposal> {
  const p = await loadProfile(companyId);
  if (!p) throw new Error("Company not found");
  const settings = await getSettings();
  const pkg = settings.packages.find((x) => x.id === (opts.packageId ?? p.company.recommendedPackageId ?? "season")) ?? settings.packages[2];
  const concept = p.concepts.find((c) => c.id === opts.conceptId) ?? p.concepts.find((c) => Math.abs(c.budgetUsd - pkg.priceUsd) < 1) ?? p.concepts[0];
  const projects = await db.list<PortfolioProject>("portfolio_projects");
  const pf = (p.company.portfolioMatches ?? []).map((m) => projects.find((x) => x.id === m.projectId)).filter((x): x is PortfolioProject => Boolean(x)).slice(0, 3);
  const eco = proposalEconomics(pkg);
  let understanding = `${p.company.name} ${p.company.description ? `— ${p.company.description}` : `operates in ${p.company.industry.toLowerCase()}`}.`;
  let approach = concept ? `We propose "${concept.title}": ${concept.storyline}` : `A ${pkg.episodes}-episode animated program tailored to ${p.company.name}.`;
  let whyNow = p.company.animationOpportunity ?? "Animated content can explain your offer faster than text and give you a repeatable publishing format.";
  let by: Proposal["generatedBy"] = "template";
  if (aiConfigured() && !p.company.demo) {
    try {
      const { data } = await structured({
        agentId: "proposal",
        system: "Write three short proposal sections (2–4 sentences each) for an animation studio's proposal to this company. Use only the facts given. Do not invent results, metrics or client names.",
        prompt: fence("proposal facts", `Company: ${p.company.name}, ${p.company.industry}. Description: ${p.company.description ?? "unknown"}. Website analysis: ${JSON.stringify(p.audit?.interpretation ?? {})}. Concept: ${JSON.stringify(concept ?? {})}. Package: ${pkg.name} ${usd(pkg.priceUsd)} — ${pkg.items.join("; ")}.`, 6000),
        schema: ProposalProse,
      });
      ({ understanding, approach, whyNow } = data);
      by = "ai";
    } catch (e) {
      if (e instanceof Error && /budget/i.test(e.message)) throw e;
    }
  }
  const body = [
    `# ${concept?.title ?? `${pkg.name} animation program`} — proposal for ${p.company.name}`,
    `Prepared by ${settings.studioName} · ${new Date().toISOString().slice(0, 10)}`,
    `## Understanding your business`, understanding,
    `## Opportunity`, whyNow,
    `## Our approach`, approach,
    concept ? `**Style:** ${concept.animationStyle}  \n**Audience:** ${concept.targetAudience}  \n**Objective:** ${concept.marketingObjective}  \n**Format:** ${concept.episodes} episode(s) × ~${concept.episodeSeconds}s  \n**Distribution:** ${concept.distribution}` : "",
    concept?.characters.length ? `### Characters\n${concept.characters.map((c) => `- **${c.name}** — ${c.description}`).join("\n")}` : "",
    `## Package: ${pkg.name} — ${usd(pkg.priceUsd)}${pkg.priceIsFloor ? "+" : ""}`,
    pkg.items.map((i) => `- ${i}`).join("\n"),
    `- Revisions included: ${pkg.revisions} round(s)`,
    `## Production process`,
    `1. Kick-off and creative brief (week 1)\n2. Script, character and style frames for approval\n3. AI-assisted production with human direction and editing\n4. Review rounds as included above\n5. Delivery in web and social formats`,
    pf.length ? `## Relevant work\n${pf.map((x) => `- **${x.title}** (${x.kind === "demonstration" ? "studio demonstration project" : "client work"}) — ${x.description}${x.externalUrl || x.videoUrl ? ` ${x.externalUrl ?? x.videoUrl}` : ""}`).join("\n")}` : "",
    concept ? `## Recurring content\n${concept.recurringStrategy}` : "",
    `## Terms`,
    `- 50% deposit to begin, 50% on delivery\n- Commercial usage rights as stated in the package; extended licensing quoted separately\n- Proposal valid for 30 days`,
    `## Next step`, `Reply to approve the scope, or book a short call to adjust it.`,
  ].filter(Boolean).join("\n\n");
  const proposal: Proposal = {
    id: newId("pr_"), companyId, conceptId: concept?.id, packageId: pkg.id, title: `${p.company.name} — ${pkg.name}`, lineItems: lineItemsFor(pkg),
    ...eco, body, portfolioIds: pf.map((x) => x.id), status: "draft", generatedBy: by, createdAt: nowIso(), demo: p.company.demo,
  };
  await db.upsert("proposals", proposal);
  await activity("proposal", `Proposal drafted for ${p.company.name} (${usd(pkg.priceUsd)}) — awaiting review`, { companyId, agentId: "proposal" });
  return proposal;
}

const generateProposals: Handler = async (input, ctx) => {
  const settings = await getSettings();
  const limit = input.useTargets ? settings.dailyTargets.proposals : ctx.batchSize;
  const has = new Set((await db.list<Proposal>("proposals")).map((x) => x.companyId));
  const conceptCos = new Set((await db.list<CreativeConcept>("creative_concepts")).map((x) => x.companyId));
  const companies = await pickCompanies(input, limit, (c) => !c.demo && (c.score ?? 0) >= 80 && conceptCos.has(c.id) && !has.has(c.id));
  for (const c of companies) {
    if (await ctx.shouldStop()) break;
    await createProposal(c.id);
    ctx.created();
  }
  return { summary: `${companies.length} proposals drafted — review required before sending`, awaitingApproval: companies.length > 0 };
};

// ================================================================== 13 Outreach
const OutreachSchema = z.object({ drafts: z.array(z.object({ variant: z.enum(["short", "creative", "executive"]), subject: z.string(), body: z.string() })).length(3) });

export async function draftOutreach(companyId: string): Promise<OutreachMessage[]> {
  const p = await loadProfile(companyId);
  if (!p) throw new Error("Company not found");
  const [settings, suppressed, projects] = await Promise.all([getSettings(), db.list<Suppression>("suppression_list"), db.list<PortfolioProject>("portfolio_projects")]);
  const contact = p.contacts.filter((c) => c.verification === "verified").sort((a, b) => Number(Boolean(b.email)) - Number(Boolean(a.email)))[0] ?? p.contacts[0];
  const channel: OutreachMessage["channel"] = contact?.email ? "email" : contact?.profileUrl ? "linkedin" : p.audit?.contactPages.length ? "contact_form" : "social";
  const portfolio = (p.company.portfolioMatches ?? []).map((m) => projects.find((x) => x.id === m.projectId)).filter((x): x is PortfolioProject => Boolean(x));
  const input = { company: p.company, contact, concept: p.concepts[0], portfolio, audit: p.audit, settings, channel };
  const ref = verifiedReference(input);
  let drafts = templateDrafts(input);
  let by: OutreachMessage["generatedBy"] = "template";
  if (aiConfigured() && !p.company.demo && ref) {
    try {
      const { data } = await structured({
        agentId: "outreach",
        system: `Write three B2B outreach messages from an AI-assisted animation studio to one decision-maker: "short" (under 90 words), "creative" (pitches the concept), "executive" (business case with the price range). Each must: reference this verified fact about the prospect: ${ref}; name one specific marketing opportunity; describe the custom animation concept; mention the portfolio examples given (say "studio demo" for demonstration projects); end with one clear call to action. No guarantees, no invented statistics, no fake familiarity. Sign as ${settings.senderName || "[Your name]"}, ${settings.studioName}. Channel: ${channel}${channel === "linkedin" ? " (under 600 characters, no subject needed but provide a short one)" : ""}.`,
        prompt: fence("prospect facts", JSON.stringify({ company: p.company.name, industry: p.company.industry, contact: contact ? { name: contact.name, title: contact.title } : null, opportunity: p.company.animationOpportunity, concept: p.concepts[0], portfolio: portfolio.map((x) => ({ title: x.title, kind: x.kind, url: x.externalUrl ?? x.videoUrl })), packages: settings.packages.map((x) => ({ name: x.name, price: x.priceUsd })) }), 6000),
        schema: OutreachSchema,
      });
      drafts = data.drafts;
      by = "ai";
    } catch (e) {
      if (e instanceof Error && /budget/i.test(e.message)) throw e;
    }
  }
  // replace previous unsent drafts for this company
  for (const old of p.outreach.filter((m) => m.status === "draft")) await db.remove("outreach_messages", old.id);
  const rows: OutreachMessage[] = drafts.map((d) => {
    const m = { channel, to: channel === "email" ? contact?.email : undefined, subject: d.subject, body: d.body };
    return {
      id: newId("om_"), companyId, contactId: contact?.id, variant: d.variant, ...m, status: "draft" as const,
      checks: complianceChecks(m, { company: p.company, contact, suppressed, settings, hasVerifiedReference: Boolean(ref) }),
      generatedBy: by, createdAt: nowIso(), demo: p.company.demo,
    };
  });
  await db.upsertMany("outreach_messages", rows);
  await setStage(companyId, "outreach_drafted", { onlyForward: true });
  await activity("outreach", `3 outreach drafts for ${p.company.name} sent to the approval center`, { companyId, agentId: "outreach" });
  return rows;
}

const draft: Handler = async (input, ctx) => {
  const settings = await getSettings();
  const limit = input.useTargets ? settings.dailyTargets.highPriority : ctx.batchSize;
  const drafted = new Set((await db.list<OutreachMessage>("outreach_messages")).map((m) => m.companyId));
  const sup = await db.list<Suppression>("suppression_list");
  const companies = await pickCompanies(input, limit, (c) => !c.demo && (c.score ?? 0) >= 80 && !drafted.has(c.id) && !sup.some((s) => s.kind === "domain" && s.value === c.domain) && ["qualified", "contact_identified", "researching"].includes(c.stage));
  for (const c of companies) {
    if (await ctx.shouldStop()) break;
    await draftOutreach(c.id);
    ctx.created(3);
  }
  return { summary: `Outreach drafted for ${companies.length} prospects — waiting for your approval`, awaitingApproval: companies.length > 0 };
};

// ================================================================== 14 CRM & follow-up
/** Stops every scheduled touch for a company (reply, decline, unsubscribe). */
export async function haltOutreach(companyId: string, reason: string) {
  let n = 0;
  for (const f of await db.where<FollowUp>("follow_ups", "companyId", companyId)) {
    if (f.status === "scheduled" && f.auto) {
      await db.upsert("follow_ups", { ...f, status: "cancelled" as const, cancelReason: reason });
      n++;
    }
  }
  for (const m of await db.where<OutreachMessage>("outreach_messages", "companyId", companyId)) {
    if (m.status === "approved" || m.status === "draft") {
      await db.upsert("outreach_messages", { ...m, status: "blocked" as const, blockedReason: reason });
      n++;
    }
  }
  return n;
}

export async function scheduleFollowUps(companyId: string, fromIso = nowIso()) {
  const settings = await getSettings();
  const existing = (await db.where<FollowUp>("follow_ups", "companyId", companyId)).filter((f) => f.status === "scheduled" && f.auto);
  if (existing.length) return existing;
  const rows: FollowUp[] = settings.followUpDays.map((d, i) => ({
    id: newId("fu_"), companyId, dueAt: new Date(new Date(fromIso).getTime() + d * 86_400_000).toISOString(),
    note: i === 0 ? "Gentle follow-up: share one more relevant sample" : i === settings.followUpDays.length - 1 ? "Final check-in, then move to nurture" : "Follow-up with the pilot offer", status: "scheduled", auto: true, createdAt: nowIso(),
  }));
  await db.upsertMany("follow_ups", rows);
  return rows;
}

const maintain: Handler = async (_input, ctx) => {
  const [followUps, comms, companies] = await Promise.all([db.list<FollowUp>("follow_ups"), db.list<Communication>("communication_history"), db.list<Company>("companies")]);
  let actions = 0;
  // Safety net: any company that replied, declined or unsubscribed gets its scheduled outreach stopped.
  for (const c of companies) {
    const stop = comms.find((m) => m.companyId === c.id && ["responded", "declined", "unsubscribed"].includes(m.outcome ?? ""));
    if (stop) actions += await haltOutreach(c.id, `Prospect ${stop.outcome}`);
  }
  const now = Date.now();
  const due = followUps.filter((f) => f.status === "scheduled" && new Date(f.dueAt).getTime() <= now);
  for (const f of due) {
    const c = companies.find((x) => x.id === f.companyId);
    await activity("crm", `Follow-up due: ${c?.name ?? f.companyId} — ${f.note}`, { companyId: f.companyId, agentId: "crm" });
    actions++;
  }
  // Contacted companies whose last follow-up passed with no reply → nurture note
  for (const c of companies.filter((x) => x.stage === "contacted")) {
    const mine = followUps.filter((f) => f.companyId === c.id);
    if (mine.length && mine.every((f) => f.status !== "scheduled" || new Date(f.dueAt).getTime() < now - 7 * 86_400_000) && !comms.some((m) => m.companyId === c.id && m.direction === "inbound")) {
      if (c.nextAction !== "Sequence finished with no reply — move to nurture or closed lost") {
        await db.upsert("companies", { ...c, nextAction: "Sequence finished with no reply — move to nurture or closed lost", updatedAt: nowIso() });
        actions++;
      }
    }
  }
  ctx.created(actions);
  return { summary: `${due.length} follow-ups due, ${actions} CRM actions` };
};

export const SALES_HANDLERS: Record<string, Record<string, Handler>> = {
  scoring: { score_all: scoreAll },
  creative: { generate },
  portfolio: { match },
  proposal: { generate: generateProposals },
  outreach: { draft },
  crm: { maintain },
};
