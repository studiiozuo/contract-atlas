import "server-only";
// Lead records: creation with domain dedup, the full intelligence profile, rescoring and deletion.
import { db, newId, nowIso } from "./db";
import { COMPANY_CHILD_TABLES } from "./db/tables";
import { industryProfile } from "./defaults";
import { estimateDeal, nextActionFor, scoreLead } from "./engine/scoring";
import { normalizeDomain } from "./domain";
import { activity, getIndustries, getSettings } from "./services";
import type {
  BuyingSignal, Communication, Company, CompetitorReport, Contact, CreativeConcept, FollowUp, FundingEvent, LeadScore, OutreachMessage,
  PipelineEntry, Proposal, ResearchSource, SocialAudit, WebsiteAudit, Contract, Payment, ProductionProject,
} from "./types";

export async function findByDomain(domain: string): Promise<Company | null> {
  return (await db.where<Company>("companies", "domain", domain))[0] ?? null;
}

export interface NewLead {
  name: string;
  website: string;
  industry: string;
  country?: string;
  state?: string;
  city?: string;
  description?: string;
  descriptionSource?: Company["descriptionSource"];
  discoveredBy: string;
  campaignId?: string;
  source?: { url: string; title: string; kind: ResearchSource["kind"] };
  demo?: boolean;
}

/** Creates a lead unless its normalized domain already exists (dedup). */
export async function createLead(n: NewLead): Promise<{ company: Company; created: boolean }> {
  const domain = normalizeDomain(n.website);
  if (!domain) throw new Error(`Not a valid company website: ${n.website}`);
  const existing = await findByDomain(domain);
  if (existing) {
    if (n.source && !existing.sources.includes(n.source.url)) {
      await db.upsert("companies", { ...existing, sources: [...existing.sources, n.source.url], updatedAt: nowIso() });
      await addSource(existing.id, n.source.url, n.source.title, n.source.kind, n.discoveredBy);
    }
    return { company: existing, created: false };
  }
  const company: Company = {
    id: newId("co_"),
    name: n.name.slice(0, 120),
    domain,
    website: n.website.startsWith("http") ? n.website : `https://${domain}`,
    industry: n.industry,
    country: n.country,
    state: n.state,
    city: n.city,
    description: n.description,
    descriptionSource: n.descriptionSource ?? (n.description ? "unverified" : undefined),
    socialLinks: [],
    stage: "new",
    confidence: "low",
    discoveredAt: nowIso(),
    discoveredBy: n.discoveredBy,
    campaignId: n.campaignId,
    sources: n.source ? [n.source.url] : [],
    demo: n.demo,
    updatedAt: nowIso(),
  };
  await db.upsert("companies", company);
  await db.upsert<PipelineEntry>("sales_pipeline", { id: company.id, companyId: company.id, stage: "new", valueUsd: 0, history: [{ stage: "new", at: nowIso() }], updatedAt: nowIso(), demo: n.demo });
  if (n.source) await addSource(company.id, n.source.url, n.source.title, n.source.kind, n.discoveredBy);
  await activity("discovery", `Discovered ${company.name} (${domain})`, { companyId: company.id, agentId: n.discoveredBy });
  return { company, created: true };
}

export async function addSource(companyId: string | undefined, url: string, title: string, kind: ResearchSource["kind"], agentId: string) {
  const id = `src_${Buffer.from(`${companyId ?? ""}|${url}`).toString("base64url").slice(0, 40)}`;
  await db.upsert<ResearchSource>("research_sources", { id, companyId, url, title: title.slice(0, 200), kind, agentId, retrievedAt: nowIso() });
}

export interface LeadProfile {
  company: Company;
  contacts: Contact[];
  funding: FundingEvent[];
  signals: BuyingSignal[];
  audit: WebsiteAudit | null;
  social: SocialAudit[];
  competitors: CompetitorReport[];
  sources: ResearchSource[];
  score: LeadScore | null;
  concepts: CreativeConcept[];
  proposals: Proposal[];
  outreach: OutreachMessage[];
  comms: Communication[];
  followUps: FollowUp[];
  pipeline: PipelineEntry | null;
  contracts: Contract[];
  payments: Payment[];
  production: ProductionProject[];
}

export async function loadProfile(companyId: string): Promise<LeadProfile | null> {
  const company = await db.get<Company>("companies", companyId);
  if (!company) return null;
  const by = <T extends { id: string }>(t: Parameters<typeof db.where>[0]) => db.where<T>(t, "companyId", companyId);
  const [contacts, funding, signals, audits, social, competitors, sources, score, concepts, proposals, outreach, comms, followUps, pipeline, contracts, payments, production] = await Promise.all([
    by<Contact>("contacts"), by<FundingEvent>("funding_events"), by<BuyingSignal>("buying_signals"), by<WebsiteAudit>("website_audits"),
    by<SocialAudit>("social_media_audits"), by<CompetitorReport>("competitor_reports"), by<ResearchSource>("research_sources"),
    db.get<LeadScore>("lead_scores", companyId), by<CreativeConcept>("creative_concepts"), by<Proposal>("proposals"), by<OutreachMessage>("outreach_messages"),
    by<Communication>("communication_history"), by<FollowUp>("follow_ups"), db.get<PipelineEntry>("sales_pipeline", companyId),
    by<Contract>("contracts"), by<Payment>("payments"), by<ProductionProject>("production_projects"),
  ]);
  const desc = <T>(k: keyof T) => (a: T, b: T) => String(b[k] ?? "").localeCompare(String(a[k] ?? ""));
  return {
    company, contacts, funding: funding.sort(desc("announcedOn")), signals: signals.sort(desc("detectedAt")),
    audit: audits.sort(desc("fetchedAt"))[0] ?? null, social, competitors: competitors.sort(desc("createdAt")), sources,
    score, concepts: concepts.sort(desc("createdAt")), proposals: proposals.sort(desc("createdAt")), outreach: outreach.sort(desc("createdAt")),
    comms: comms.sort(desc("at")), followUps: followUps.sort(desc("dueAt")), pipeline, contracts, payments, production,
  };
}

/** Lead Scoring Agent core: recomputes score, tier, estimates and next action from stored evidence. */
export async function rescore(companyId: string): Promise<LeadScore | null> {
  const p = await loadProfile(companyId);
  if (!p) return null;
  const [industries, settings] = await Promise.all([getIndustries(), getSettings()]);
  const result = scoreLead({
    company: p.company, industry: industryProfile(p.company.industry, industries), audit: p.audit, social: p.social,
    funding: p.funding, signals: p.signals, contacts: p.contacts, sourceCount: new Set(p.sources.map((s) => s.url)).size,
  });
  const recurringPts = result.breakdown.find((b) => b.key === "recurring")!.points;
  const deal = estimateDeal(result.total, p.funding, recurringPts, settings.packages);
  const history = [...(p.score?.history ?? []), { at: result.computedAt, total: result.total }].slice(-30);
  const score: LeadScore = { ...result, id: companyId, history };
  await db.upsert("lead_scores", score);
  const confPts = result.breakdown.find((b) => b.key === "confidence")!.points;
  const company: Company = {
    ...p.company,
    score: result.total,
    tier: result.tier,
    estimatedValueUsd: deal.estimatedValueUsd,
    recommendedPackageId: deal.packageId,
    recurringPotential: deal.recurringPotential,
    recurringMonthlyUsd: deal.recurringMonthlyUsd,
    buyingIntent: p.signals.some((s) => s.classification === "confirmed") ? "confirmed" : p.signals.length ? "speculative" : "none",
    confidence: confPts >= 4 ? "high" : confPts >= 2 ? "medium" : "low",
    nextAction: nextActionFor(p.company, result),
    updatedAt: nowIso(),
  };
  if (company.stage === "researching" && result.total >= 70) company.stage = "qualified";
  if (company.stage === "new" && p.audit) company.stage = result.total >= 70 ? "qualified" : "researching";
  await db.upsert("companies", company);
  if (company.stage !== p.company.stage) {
    const entry = p.pipeline ?? { id: companyId, companyId, stage: company.stage, valueUsd: 0, history: [], updatedAt: nowIso() };
    await db.upsert<PipelineEntry>("sales_pipeline", { ...entry, stage: company.stage, valueUsd: deal.estimatedValueUsd, history: [...entry.history, { stage: company.stage, at: nowIso() }], updatedAt: nowIso() });
  } else if (p.pipeline) await db.upsert<PipelineEntry>("sales_pipeline", { ...p.pipeline, valueUsd: deal.estimatedValueUsd, updatedAt: nowIso() });
  return score;
}

/** Data deletion: removes a company and every record that belongs to it. */
export async function deleteCompany(companyId: string) {
  const c = await db.get<Company>("companies", companyId);
  for (const t of COMPANY_CHILD_TABLES) {
    const rows = await db.where<{ id: string }>(t, "companyId", companyId);
    for (const r of rows) await db.remove(t, r.id);
  }
  await db.remove("lead_scores", companyId);
  await db.remove("sales_pipeline", companyId);
  await db.remove("companies", companyId);
  await activity("security", `Deleted ${c?.name ?? companyId} and all related records`);
}
