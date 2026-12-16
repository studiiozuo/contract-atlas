import "server-only";
// Data access for the funding command center: dedupe-aware inserts, audit trail and settings.
import { db, newId } from "../db";
import {
  contactDedupeKey,
  DEFAULT_DEADLINE,
  DEFAULT_TARGET,
  leadDedupeKey,
  qualify,
  sourceDedupeKey,
  taskDedupeKey,
} from "./engine";
import type {
  ClosingTask,
  Communication,
  FundingDeal,
  FundingLead,
  FundingSettings,
  FundingSource,
  FundingTransaction,
  InvestorContact,
} from "./types";

const now = () => new Date().toISOString();

// ------------------------------------------------------------------ audit
export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  entityId?: string;
  detail?: string;
}
export async function audit(actor: string, action: string, entity: string, entityId?: string, detail?: string) {
  const e: AuditEntry = { id: newId("aud_"), at: now(), actor, action, entity, entityId, detail: detail?.slice(0, 2000) };
  await db.upsert("audit_log", e).catch((err) => console.error("[audit]", err));
}

// ------------------------------------------------------------------ settings
export const DEFAULT_FACTS = [
  { text: "Bathtub CEOs is an AI-powered animation studio developing original intellectual property.", verified: true },
  { text: "PixelSpun is the studio's technology company.", verified: true },
  { text: "Founder: Yang Zuo. Founder-led studio with an AI-assisted workforce.", verified: true },
  { text: "Produces original 90-second animated episodes and 12-episode seasons.", verified: false },
  { text: "Revenue model: commissioned animation, sponsorships, licensing, merchandise and original IP.", verified: true },
  { text: "Advantage: rapid AI-assisted production, lower production costs and integrated digital commerce.", verified: false },
];

export async function getFundingSettings(): Promise<FundingSettings> {
  const s = await db.get<FundingSettings>("settings", "funding");
  if (s) return s;
  const fresh: FundingSettings = {
    id: "funding",
    targetUsd: Number(process.env.FUNDING_TARGET_USD ?? DEFAULT_TARGET),
    deadline: process.env.FUNDING_DEADLINE ?? DEFAULT_DEADLINE,
    company: { studio: "Bathtub CEOs", technology: "PixelSpun", founder: "Yang Zuo", facts: DEFAULT_FACTS },
    outreach: { requireApproval: true, dailySendLimit: Number(process.env.OUTREACH_DAILY_LIMIT ?? 25), followUpAfterDays: [3, 6], maxFollowUps: 2 },
    compliance: { exemption: "undetermined", counselReviewed: false },
    scout: { cursor: 0, maxSearchesPerRun: 6 },
    updatedAt: now(),
  };
  await db.upsert("settings", fresh);
  return fresh;
}
export async function saveFundingSettings(patch: Partial<FundingSettings>): Promise<FundingSettings> {
  const s = await getFundingSettings();
  const next = { ...s, ...patch, id: "funding" as const, updatedAt: now() };
  await db.upsert("settings", next);
  return next;
}

// ------------------------------------------------------------------ reads
export const listLeads = () => db.list<FundingLead>("funding_leads");
export const listContacts = () => db.list<InvestorContact>("investor_contacts");
export const listDeals = () => db.list<FundingDeal>("funding_deals");
export const listComms = () => db.list<Communication>("funding_communications");
export const listTasks = () => db.list<ClosingTask>("closing_tasks");
export const listTransactions = () => db.list<FundingTransaction>("funding_transactions");
export const listSources = () => db.list<FundingSource>("funding_sources");
export const getLead = (id: string) => db.get<FundingLead>("funding_leads", id);
export const getDeal = (id: string) => db.get<FundingDeal>("funding_deals", id);
export const getComm = (id: string) => db.get<Communication>("funding_communications", id);

export async function contactsFor(leadId: string) {
  return (await listContacts()).filter((c) => c.leadId === leadId);
}
export async function commsFor(leadId: string) {
  return (await listComms()).filter((c) => c.leadId === leadId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// ------------------------------------------------------------------ writes (dedupe-aware)
export async function saveLead(lead: FundingLead) {
  lead.updatedAt = now();
  return db.upsert("funding_leads", lead);
}

/** Insert a new lead unless one with the same organization already exists. Returns [lead, created]. */
export async function insertLead(input: Omit<FundingLead, "id" | "dedupeKey" | "updatedAt">): Promise<[FundingLead, boolean]> {
  const dedupeKey = leadDedupeKey(input);
  const all = await listLeads();
  const nameKey = leadDedupeKey({ name: input.name });
  const existing = all.find((l) => l.dedupeKey === dedupeKey || leadDedupeKey({ name: l.name }) === nameKey);
  if (existing) return [existing, false];
  const lead: FundingLead = { ...input, id: newId("fl_"), dedupeKey, updatedAt: now() };
  try {
    await db.upsert("funding_leads", lead);
  } catch (e) {
    // unique violation from a concurrent insert: treat as duplicate
    if (/duplicate|unique/i.test(String(e))) {
      const again = (await listLeads()).find((l) => l.dedupeKey === dedupeKey);
      if (again) return [again, false];
    }
    throw e;
  }
  return [lead, true];
}

export async function upsertContact(input: Omit<InvestorContact, "id" | "dedupeKey" | "createdAt" | "updatedAt">): Promise<InvestorContact> {
  const dedupeKey = contactDedupeKey(input);
  const existing = (await listContacts()).find((c) => c.dedupeKey === dedupeKey);
  if (existing) {
    const merged: InvestorContact = {
      ...existing,
      title: existing.title ?? input.title,
      isDecisionMaker: existing.isDecisionMaker || input.isDecisionMaker,
      sourceBacked: existing.sourceBacked || input.sourceBacked,
      verified: existing.verified || input.verified,
      sourceUrl: existing.sourceUrl ?? input.sourceUrl,
      lastVerifiedAt: input.lastVerifiedAt ?? existing.lastVerifiedAt,
      updatedAt: now(),
    };
    return db.upsert("investor_contacts", merged);
  }
  const c: InvestorContact = { ...input, id: newId("ic_"), dedupeKey, createdAt: now(), updatedAt: now() };
  return db.upsert("investor_contacts", c);
}

export async function addSource(url: string, title: string, agentId: string, leadId?: string): Promise<FundingSource> {
  const dedupeKey = sourceDedupeKey(url, leadId);
  const existing = (await listSources()).find((s) => s.dedupeKey === dedupeKey);
  if (existing) return existing;
  const s: FundingSource = { id: newId("src_"), dedupeKey, url, title: title.slice(0, 300), leadId, retrievedAt: now(), agentId };
  return db.upsert("funding_sources", s);
}

export async function saveDeal(d: FundingDeal) {
  d.updatedAt = now();
  return db.upsert("funding_deals", d);
}

/** Creates the deal for a lead (one per lead) at the Qualified stage, or returns the existing one. */
export async function ensureDeal(lead: FundingLead, actor: string): Promise<FundingDeal> {
  const existing = (await listDeals()).find((d) => d.leadId === lead.id);
  if (existing) return existing;
  const deal: FundingDeal = {
    id: newId("fd_"),
    leadId: lead.id,
    name: lead.name,
    stage: "qualified",
    fundingType: lead.fundingType,
    potentialAmount: lead.checkSizeMax ?? lead.checkSizeMin,
    decisionMaker: lead.decisionMakerName ? `${lead.decisionMakerName}${lead.decisionMakerTitle ? `, ${lead.decisionMakerTitle}` : ""}` : undefined,
    outstandingQuestions: [],
    requiredDocuments: [],
    objections: [],
    nextAction: lead.nextAction,
    stageHistory: [{ stage: "qualified", at: now(), by: actor }],
    createdAt: now(),
    updatedAt: now(),
  };
  await db.upsert("funding_deals", deal);
  await saveLead({ ...lead, status: "in_pipeline", dealId: deal.id });
  await audit(actor, "deal.create", "deal", deal.id, lead.name);
  return deal;
}

export async function saveComm(c: Communication) {
  c.updatedAt = now();
  return db.upsert("funding_communications", c);
}
/** Insert a communication unless its idempotency key already exists (send-once guarantee). */
export async function insertCommOnce(c: Omit<Communication, "id" | "createdAt" | "updatedAt">): Promise<[Communication, boolean]> {
  const existing = (await listComms()).find((x) => x.idempotencyKey === c.idempotencyKey);
  if (existing) return [existing, false];
  const doc: Communication = { ...c, id: newId("cm_"), createdAt: now(), updatedAt: now() };
  try {
    await db.upsert("funding_communications", doc);
  } catch (e) {
    if (/duplicate|unique/i.test(String(e))) {
      const again = (await listComms()).find((x) => x.idempotencyKey === c.idempotencyKey);
      if (again) return [again, false];
    }
    throw e;
  }
  return [doc, true];
}

export async function addTask(dealId: string, title: string, kind: ClosingTask["kind"], createdBy: string, due?: string): Promise<ClosingTask | null> {
  const dedupeKey = taskDedupeKey(dealId, title);
  if ((await listTasks()).some((t) => t.dedupeKey === dedupeKey)) return null;
  const t: ClosingTask = { id: newId("ct_"), dedupeKey, dealId, title: title.slice(0, 300), kind, status: "open", due, createdBy, createdAt: now(), updatedAt: now() };
  await db.upsert("closing_tasks", t);
  return t;
}

export async function addTransaction(t: Omit<FundingTransaction, "id" | "createdAt">) {
  const doc: FundingTransaction = { ...t, id: newId("tx_"), createdAt: now() };
  await db.upsert("funding_transactions", doc);
  return doc;
}

// ------------------------------------------------------------------ scoring
export async function rescoreLead(lead: FundingLead, settings?: FundingSettings): Promise<FundingLead> {
  const s = settings ?? (await getFundingSettings());
  const contacts = await contactsFor(lead.id);
  const q = qualify(lead, contacts, { targetUsd: s.targetUsd, deadline: s.deadline });
  const next: FundingLead = { ...lead, qualification: q };
  if (lead.status === "researched" || lead.status === "qualified" || lead.status === "low_priority") next.status = q.total >= 60 ? "qualified" : "low_priority";
  await saveLead(next);
  return next;
}
