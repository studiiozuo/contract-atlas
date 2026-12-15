import { z } from "zod";
import {
  COMPANY_STATUSES, MESSAGE_TYPES, MAX_INITIAL_WORDS, REQUIRED_PLACEHOLDERS,
  ScoreBreakdown, SocialPresence, TriggerEvent, VideoEmbed,
  breakdownProblems, isFreeMailDomain, isRoleAddress, normalizeDomain, pitchWordCount, statusForScore,
  type PrismaClient,
} from "@sp/db";
import { defineTool, ToolError } from "../tool.js";

const id = z.string().trim().min(1).max(64);
const shortText = (max: number) => z.string().trim().min(1).max(max);
const domainField = z.string().trim().max(2048).transform((d, c) => {
  const n = normalizeDomain(d);
  if (!n) { c.addIssue({ code: "custom", message: "not a valid domain or URL" }); return z.NEVER; }
  return n;
});
const emailField = z.email().max(254).transform((e) => e.toLowerCase());

async function suppressionFor(prisma: PrismaClient, email?: string | null, domain?: string | null) {
  const values = [email, domain ?? email?.split("@")[1]].filter((v): v is string => !!v).map((v) => v.toLowerCase());
  if (!values.length) return null;
  return prisma.suppression.findFirst({ where: { value: { in: values } } });
}

async function requireCompany(prisma: PrismaClient, companyId: string) {
  const c = await prisma.company.findUnique({ where: { id: companyId } });
  if (!c) throw new ToolError(`No company with id ${companyId}`, "not_found");
  return c;
}

async function requireSettings(prisma: PrismaClient) {
  const s = await prisma.settings.findUnique({ where: { id: "default" } });
  if (!s) throw new ToolError("Settings row missing; run `pnpm db:seed`", "not_configured");
  return s;
}

// ---------------------------------------------------------------- companies

export const upsertCompany = defineTool({
  name: "upsert_company",
  description:
    "Create or update a company, deduplicated by normalized domain. New companies start with status `new`. " +
    "Companies whose domain is on the suppression list are not saved (returns suppressed: true).",
  input: z.object({
    name: shortText(200),
    domain: domainField.describe("Domain or website URL; normalized to example.com"),
    website: z.url({ protocol: /^https?$/ }).max(2048).optional(),
    industry: shortText(120).optional(),
    location: shortText(200).optional(),
    size: shortText(40).optional().describe('e.g. "11-50"'),
    source: shortText(40).default("manual").describe('e.g. "google_places", "manual"'),
    sourceRef: shortText(200).optional().describe("e.g. Google Place ID"),
  }),
  async handler(input, { prisma }) {
    const sup = await suppressionFor(prisma, null, input.domain);
    if (sup) return { suppressed: true, reason: sup.reason, domain: input.domain, company: null, created: false };

    const existing = await prisma.company.findUnique({ where: { domain: input.domain } });
    const data = {
      name: input.name, website: input.website ?? `https://${input.domain}`, industry: input.industry,
      location: input.location, size: input.size, sourceRef: input.sourceRef,
    };
    if (existing) {
      // Fill gaps only; never overwrite what research or a person already set.
      const patch = Object.fromEntries(
        Object.entries(data).filter(([k, v]) => v !== undefined && (existing as any)[k] == null),
      );
      const company = Object.keys(patch).length
        ? await prisma.company.update({ where: { id: existing.id }, data: patch })
        : existing;
      return { suppressed: false, created: false, company };
    }
    const company = await prisma.company.create({
      data: { ...data, domain: input.domain, source: input.source, status: "new" },
    });
    await prisma.leadEvent.create({ data: { companyId: company.id, kind: "created", detail: `Added from ${input.source}` } });
    return { suppressed: false, created: true, company };
  },
});

// ---------------------------------------------------------------- contacts

export const upsertContact = defineTool({
  name: "upsert_contact",
  description:
    "Create or update a contact at a company (keyed by company + email). Business addresses only: consumer mail " +
    "(gmail.com etc.) and suppressed addresses are refused. linkedinUrl is stored if supplied; never scraped.",
  input: z.object({
    companyId: id,
    email: emailField,
    name: shortText(120).optional(),
    role: shortText(120).optional(),
    emailConfidence: z.number().int().min(0).max(100).optional(),
    linkedinUrl: z.url().max(500).refine((u) => /^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(u), "must be a linkedin.com URL").optional(),
  }),
  async handler(input, { prisma }) {
    await requireCompany(prisma, input.companyId);
    const domain = input.email.split("@")[1]!;
    if (isFreeMailDomain(domain)) throw new ToolError(`${input.email} is a consumer address; B2B addresses only`, "free_mail");
    const sup = await suppressionFor(prisma, input.email);
    if (sup) throw new ToolError(`${input.email} is suppressed (${sup.reason})`, "suppressed");

    const data = {
      name: input.name, role: input.role, emailConfidence: input.emailConfidence,
      linkedinUrl: input.linkedinUrl, isRoleAddress: isRoleAddress(input.email),
    };
    const contact = await prisma.contact.upsert({
      where: { companyId_email: { companyId: input.companyId, email: input.email } },
      create: { companyId: input.companyId, email: input.email, ...data },
      update: Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)),
    });
    return { contact };
  },
});

// ---------------------------------------------------------------- research

export const saveResearch = defineTool({
  name: "save_research",
  description:
    "Save (or replace) the research for a company: site summary, whether it has video and how good it is, " +
    "social presence, recent trigger events and pain points animation could solve. Moves `new` leads to `researched`.",
  input: z.object({
    companyId: id,
    websiteSummary: shortText(3000),
    hasVideoOnSite: z.boolean(),
    videoEmbeds: z.array(VideoEmbed).max(50).default([]),
    videoQualityNotes: shortText(2000).optional(),
    socialPresence: SocialPresence.default({}),
    recentTriggers: z.array(TriggerEvent).max(20).default([]),
    painPoints: z.array(shortText(300)).max(20).default([]),
    sourcesFetched: z.array(z.url()).max(30).default([]),
  }),
  async handler({ companyId, ...r }, { prisma }) {
    const company = await requireCompany(prisma, companyId);
    const research = await prisma.research.upsert({ where: { companyId }, create: { companyId, ...r }, update: r });
    if (company.status === "new") {
      await prisma.company.update({ where: { id: companyId }, data: { status: "researched" } });
    }
    await prisma.leadEvent.create({
      data: { companyId, kind: "researched", detail: `${r.sourcesFetched.length} page(s) read; video on site: ${r.hasVideoOnSite ? "yes" : "no"}` },
    });
    return { research, status: company.status === "new" ? "researched" : company.status };
  },
});

// ---------------------------------------------------------------- scores

const PRE_OUTREACH = new Set(["new", "researched", "qualified", "disqualified"]);

export const saveScore = defineTool({
  name: "save_score",
  description:
    "Save a 0-100 fit score with its breakdown (industryFit /25, videoGap /25, budgetSignals /20, triggers /20, " +
    "contactFound /10) and reasoning. The total must equal the sum of points. Leads below the minimum score in " +
    "Settings become `disqualified` with the reason recorded; others become `qualified`. Leads already contacted keep their status.",
  input: z.object({
    companyId: id,
    total: z.number().int().min(0).max(100),
    breakdown: ScoreBreakdown,
    reasoning: shortText(2000),
  }),
  async handler({ companyId, total, breakdown, reasoning }, { prisma }) {
    const problems = breakdownProblems(total, breakdown);
    if (problems.length) throw new ToolError("Inconsistent score: " + problems.join("; "), "invalid_score");
    const [company, settings] = await Promise.all([requireCompany(prisma, companyId), requireSettings(prisma)]);

    const score = await prisma.score.upsert({
      where: { companyId },
      create: { companyId, total, breakdown, reasoning },
      update: { total, breakdown, reasoning },
    });
    let status = company.status;
    if (PRE_OUTREACH.has(company.status)) {
      status = statusForScore(total, settings.minScore);
      await prisma.company.update({
        where: { id: companyId },
        data: { status, statusReason: status === "disqualified" ? `Score ${total} < ${settings.minScore}: ${reasoning}`.slice(0, 500) : null },
      });
    }
    await prisma.leadEvent.create({ data: { companyId, kind: "scored", detail: `Scored ${total}/100 → ${status}` } });
    return { score, status, minScore: settings.minScore };
  },
});

// ---------------------------------------------------------------- messages

export const createMessageDraft = defineTool({
  name: "create_message_draft",
  description:
    "Save an outreach email as a DRAFT for human approval (it is never sent from here). The body must include " +
    "{{senderName}}, {{postalAddress}} and {{unsubscribeUrl}} placeholders; the initial email must include " +
    "{{portfolioUrl}} and keep the pitch (text before the sign-off) to 90 words or fewer. Refused for suppressed " +
    "or consumer addresses, and if a message of this type was already approved or sent.",
  input: z.object({
    companyId: id,
    contactId: id,
    type: z.enum(MESSAGE_TYPES),
    subject: shortText(150),
    body: shortText(4000),
  }),
  async handler({ companyId, contactId, type, subject, body }, { prisma }) {
    const company = await requireCompany(prisma, companyId);
    if (company.status === "disqualified") throw new ToolError("Company is disqualified", "disqualified");
    const contact = await prisma.contact.findUnique({ where: { id: contactId } });
    if (!contact || contact.companyId !== companyId) throw new ToolError("Contact not found at this company", "not_found");
    if (!contact.email) throw new ToolError("Contact has no email address", "no_email");
    if (isFreeMailDomain(contact.email.split("@")[1] ?? "")) throw new ToolError("Consumer address; B2B only", "free_mail");
    const sup = await suppressionFor(prisma, contact.email, company.domain);
    if (sup) throw new ToolError(`${sup.value} is suppressed (${sup.reason})`, "suppressed");

    const missing = REQUIRED_PLACEHOLDERS.filter((p) => !body.includes(p));
    if (type === "initial" && !body.includes("{{portfolioUrl}}")) missing.push("{{portfolioUrl}}" as never);
    if (missing.length) throw new ToolError(`Body is missing required placeholders: ${missing.join(", ")}`, "missing_placeholders");
    const words = pitchWordCount(body);
    if (words > MAX_INITIAL_WORDS) throw new ToolError(`Pitch is ${words} words; the limit is ${MAX_INITIAL_WORDS}`, "too_long");

    const key = { companyId_contactId_type: { companyId, contactId, type } };
    const existing = await prisma.message.findUnique({ where: key });
    if (existing && !["draft", "rejected"].includes(existing.status)) {
      throw new ToolError(`A ${type} message for this contact is already ${existing.status}`, "already_exists");
    }
    const message = await prisma.message.upsert({
      where: key,
      create: { companyId, contactId, type, subject, body, status: "draft" },
      update: { subject, body, status: "draft", approvedAt: null },
    });
    await prisma.leadEvent.create({ data: { companyId, kind: "draft_created", detail: `${type} drafted (${words} words)` } });
    return { message, words };
  },
});

// ---------------------------------------------------------------- reads

export const getLead = defineTool({
  name: "get_lead",
  description: "Get one company with its contacts, research, score, messages and recent timeline.",
  input: z.object({ id }),
  async handler({ id }, { prisma }) {
    const lead = await prisma.company.findUnique({
      where: { id },
      include: {
        contacts: true, research: true, score: true,
        messages: { orderBy: { createdAt: "asc" } },
        events: { orderBy: { createdAt: "desc" }, take: 30 },
      },
    });
    if (!lead) throw new ToolError(`No company with id ${id}`, "not_found");
    return lead;
  },
});

export const listLeads = defineTool({
  name: "list_leads",
  description: "List companies with optional filters (status, industry, score range, text search), sorted and paginated.",
  input: z.object({
    status: z.union([z.enum(COMPANY_STATUSES), z.array(z.enum(COMPANY_STATUSES)).min(1)]).optional(),
    industry: shortText(120).optional().describe("Substring match"),
    search: shortText(120).optional().describe("Matches name, domain or location"),
    minScore: z.number().int().min(0).max(100).optional(),
    maxScore: z.number().int().min(0).max(100).optional(),
    hasContact: z.boolean().optional(),
    orderBy: z.enum(["score", "createdAt", "name"]).default("createdAt"),
    direction: z.enum(["asc", "desc"]).default("desc"),
    limit: z.number().int().min(1).max(100).default(25),
    offset: z.number().int().min(0).default(0),
  }).refine((f) => f.minScore === undefined || f.maxScore === undefined || f.minScore <= f.maxScore, {
    message: "minScore must be <= maxScore", path: ["minScore"],
  }),
  async handler(f, { prisma }) {
    const where: any = {};
    if (f.status) where.status = { in: Array.isArray(f.status) ? f.status : [f.status] };
    if (f.industry) where.industry = { contains: f.industry };
    if (f.search) where.OR = [{ name: { contains: f.search } }, { domain: { contains: f.search } }, { location: { contains: f.search } }];
    if (f.minScore !== undefined || f.maxScore !== undefined) where.score = { total: { gte: f.minScore ?? 0, lte: f.maxScore ?? 100 } };
    if (f.hasContact !== undefined) where.contacts = f.hasContact ? { some: {} } : { none: {} };
    const orderBy = f.orderBy === "score" ? { score: { total: f.direction } } : { [f.orderBy]: f.direction };

    const [total, rows] = await Promise.all([
      prisma.company.count({ where }),
      prisma.company.findMany({
        where, orderBy, take: f.limit, skip: f.offset,
        include: { score: { select: { total: true } }, _count: { select: { contacts: true, messages: true } } },
      }),
    ]);
    return {
      total,
      leads: rows.map((c) => ({
        id: c.id, name: c.name, domain: c.domain, industry: c.industry, location: c.location, size: c.size,
        status: c.status, score: c.score?.total ?? null, contacts: c._count.contacts, messages: c._count.messages,
        createdAt: c.createdAt,
      })),
    };
  },
});

export const getSettings = defineTool({
  name: "get_settings",
  description: "Get the studio settings: ICP, offer, tone, portfolio URL, sender identity, minimum score, send cap and follow-up timing.",
  input: z.object({}),
  async handler(_, { prisma }) {
    return requireSettings(prisma);
  },
});

export const checkSuppression = defineTool({
  name: "check_suppression",
  description: "Check whether an email address or a domain is on the suppression list. Checking an email also checks its domain.",
  input: z.union([
    z.object({ email: emailField }).strict(),
    z.object({ domain: domainField }).strict(),
  ]),
  async handler(input, { prisma }) {
    const email = "email" in input ? input.email : null;
    const domain = "domain" in input ? input.domain : null;
    const hit = await suppressionFor(prisma, email, domain);
    return { suppressed: !!hit, matched: hit?.value ?? null, kind: hit?.kind ?? null, reason: hit?.reason ?? null };
  },
});
