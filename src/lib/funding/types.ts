// Bathtub CEOs — Funding Command Center domain model.
// Every record is stored as a JSON document in its own table (see supabase/migrations/0002_funding.sql).

/** How the money arrives. Determines how it is counted: equity is never mixed with commercial revenue. */
export const FUNDING_TYPES = [
  "equity",
  "safe",
  "convertible_note",
  "debt",
  "production_contract",
  "production_advance",
  "sponsorship",
  "licensing",
  "grant",
  "accelerator",
] as const;
export type FundingType = (typeof FUNDING_TYPES)[number];

export type CapitalClass = "equity" | "debt" | "commercial_revenue" | "sponsorship" | "grant";

export const CAPITAL_CLASS: Record<FundingType, CapitalClass> = {
  equity: "equity",
  safe: "equity",
  convertible_note: "equity",
  accelerator: "equity",
  debt: "debt",
  production_contract: "commercial_revenue",
  production_advance: "commercial_revenue",
  licensing: "commercial_revenue",
  sponsorship: "sponsorship",
  grant: "grant",
};

/** Securities offerings need an exemption decision before solicitation. */
export const SECURITIES_TYPES: FundingType[] = ["equity", "safe", "convertible_note", "accelerator", "debt"];
export const isSecurities = (t: FundingType) => SECURITIES_TYPES.includes(t);

export const FUNDING_TYPE_LABEL: Record<FundingType, string> = {
  equity: "Equity",
  safe: "SAFE",
  convertible_note: "Convertible note",
  debt: "Debt",
  production_contract: "Paid production contract",
  production_advance: "Production advance",
  sponsorship: "Brand sponsorship",
  licensing: "Licensing / distribution",
  grant: "Grant",
  accelerator: "Accelerator",
};

export const CATEGORIES = [
  "angel",
  "entertainment_investor",
  "ai_vc",
  "media_tech_investor",
  "animation_executive",
  "family_office",
  "strategic_corporate",
  "production_financier",
  "accelerator",
  "grant",
  "brand_sponsor",
  "production_client",
  "licensing_partner",
] as const;
export type LeadCategory = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<LeadCategory, string> = {
  angel: "Angel investor",
  entertainment_investor: "Entertainment investor",
  ai_vc: "AI venture capital",
  media_tech_investor: "Media-tech investor",
  animation_executive: "Animation executive",
  family_office: "Family office",
  strategic_corporate: "Strategic corporate",
  production_financier: "Production financier",
  accelerator: "Accelerator",
  grant: "Grant program",
  brand_sponsor: "Brand sponsor",
  production_client: "Production client",
  licensing_partner: "Licensing / distribution",
};

export type ContactChannel = "email" | "linkedin" | "phone" | "web_form" | "application_portal" | "other";

export interface InvestorContact {
  id: string;
  leadId: string;
  /** normalized email, or name+lead, unique at the database level */
  dedupeKey: string;
  name: string;
  title?: string;
  channel: ContactChannel;
  /** email address, profile URL, phone or form URL */
  value: string;
  isDecisionMaker: boolean;
  /** true once the source page was retrieved by the research tool */
  sourceBacked: boolean;
  /** true only when the founder has confirmed it (e.g. bounced/answered email, known relationship) */
  verified: boolean;
  sourceUrl?: string;
  lastVerifiedAt?: string;
  optedOut?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FundingSource {
  id: string;
  /** normalized URL (+ lead id), unique at the database level */
  dedupeKey: string;
  url: string;
  title: string;
  leadId?: string;
  retrievedAt: string;
  agentId: string;
}

export type LeadStatus = "new" | "researching" | "researched" | "qualified" | "low_priority" | "in_pipeline" | "disqualified";
export type ContactStatus = "not_contacted" | "draft_ready" | "approved" | "contacted" | "responded" | "declined" | "opted_out";

export const RESPONSE_CLASSES = [
  "interested",
  "information_requested",
  "meeting_requested",
  "reviewing_materials",
  "not_interested",
  "no_response",
  "referred",
  "opt_out",
] as const;
export type ResponseClass = (typeof RESPONSE_CLASSES)[number];
export const POSITIVE_RESPONSES: ResponseClass[] = ["interested", "information_requested", "meeting_requested", "reviewing_materials", "referred"];

/** Structured signals that the Lead Intelligence agent fills in and the qualification engine scores. */
export interface LeadSignals {
  /** thesis/portfolio explicitly covers: */
  invests: { ai: boolean; animation: boolean; media: boolean; creatorEconomy: boolean; consumerIp: boolean };
  /** early stage / pre-seed / first checks */
  earlyStage?: boolean;
  /** investments, grants, sponsorships or deals announced in the last 12 months */
  recentDeals12mo?: number;
  /** date of the most recent known deal */
  lastDealDate?: string;
  /** rolling / open application, no fixed cycle */
  rollingDecisions?: boolean;
  /** a named individual can decide alone (angel, managing partner, brand manager) */
  individualDecisionMaker?: boolean;
  hq?: string;
  /** invests or operates in the US */
  usActive?: boolean;
}

export interface QualificationComponent {
  key: "alignment" | "speed" | "access" | "amount" | "activity" | "strategic";
  label: string;
  points: number;
  max: number;
  reason: string;
}
export type PriorityTier = "immediate" | "high" | "secondary" | "low";
export interface Qualification {
  total: number;
  tier: PriorityTier;
  components: QualificationComponent[];
  /** priority order from the funding priority rules: 1 (warm angel intro) … 8 (accelerators/grants) */
  priorityRule: number;
  priorityRuleLabel: string;
  /** contact accessibility: 3 verified direct, 2 source-backed direct, 1 indirect channel, 0 none */
  access: number;
  scoredAt: string;
  note: string;
}

export interface FundingLead {
  id: string;
  /** normalized domain or name, unique at the database level */
  dedupeKey: string;
  name: string;
  category: LeadCategory;
  fundingType: FundingType;
  website?: string;
  decisionMakerName?: string;
  decisionMakerTitle?: string;
  thesis?: string;
  checkSizeMin?: number;
  checkSizeMax?: number;
  portfolio: { name: string; relevance?: string; sourceUrl?: string }[];
  recentActivity: { date?: string; summary: string; sourceUrl?: string }[];
  applicationRequirements?: string;
  /** estimated days from first meeting/application to a decision */
  decisionTimelineDays?: number;
  decisionTimelineNote?: string;
  /** deadline for an application or program, if any */
  applicationDeadline?: string;
  warmIntro?: { via: string; note?: string; confirmedByFounder: boolean };
  signals: LeadSignals;
  sourceIds: string[];
  /** fields the research could not establish */
  missing: string[];
  /** fields that were stated but not confirmed by a retrieved source */
  unverified: string[];
  status: LeadStatus;
  contactStatus: ContactStatus;
  lastResponse?: ResponseClass;
  qualification?: Qualification;
  nextAction?: string;
  dealId?: string;
  disqualifiedReason?: string;
  origin: "capital-scout" | "founder" | "research-import";
  discoveredAt: string;
  researchedAt?: string;
  lastVerifiedAt?: string;
  updatedAt: string;
}

export const DEAL_STAGES = [
  "qualified",
  "contacted",
  "responded",
  "meeting_booked",
  "due_diligence",
  "terms_proposed",
  "commitment_received",
  "funded",
] as const;
export type DealStage = (typeof DEAL_STAGES)[number];
export const STAGE_LABEL: Record<DealStage, string> = {
  qualified: "Qualified",
  contacted: "Contacted",
  responded: "Responded",
  meeting_booked: "Meeting booked",
  due_diligence: "Due diligence",
  terms_proposed: "Terms proposed",
  commitment_received: "Commitment received",
  funded: "Funded",
};
/** Stages that require documentary evidence or founder confirmation. */
export const EVIDENCE_STAGES: DealStage[] = ["commitment_received", "funded"];

export type ArchiveStatus = "declined" | "inactive";

export interface Evidence {
  kind: "signed_document" | "written_commitment" | "bank_confirmation" | "founder_confirmation";
  reference: string;
  confirmedByFounder: boolean;
  at: string;
}

export interface FundingDeal {
  id: string;
  leadId: string;
  name: string;
  stage: DealStage;
  archived?: ArchiveStatus;
  archivedReason?: string;
  fundingType: FundingType;
  potentialAmount?: number;
  structure?: string;
  decisionMaker?: string;
  outstandingQuestions: string[];
  requiredDocuments: { name: string; status: "missing" | "drafting" | "ready" | "sent"; note?: string }[];
  objections: { text: string; response?: string; status: "open" | "addressed" }[];
  nextAction?: string;
  nextActionDue?: string;
  decisionDeadline?: string;
  expectedCloseDate?: string;
  lastCommunicationAt?: string;
  /** set by the Follow-Up agent when a positive reply arrives; floats the card to the top */
  hot?: boolean;
  stalled?: boolean;
  commitmentEvidence?: Evidence & { amount: number };
  fundedEvidence?: Evidence & { amount: number };
  stageHistory: { stage: DealStage | ArchiveStatus; at: string; by: string; reason?: string }[];
  createdAt: string;
  updatedAt: string;
}

export type CommStatus = "draft" | "approved" | "sending" | "sent" | "failed" | "received" | "cancelled";
export interface Communication {
  id: string;
  /** unique at the database level; guarantees an outreach step is sent at most once even if a job is retried */
  idempotencyKey: string;
  leadId: string;
  dealId?: string;
  contactId?: string;
  direction: "outbound" | "inbound";
  channel: "email" | "linkedin" | "other";
  kind: "initial_outreach" | "follow_up" | "reply" | "deal_response" | "note";
  sequence?: number;
  status: CommStatus;
  to?: string;
  from?: string;
  subject?: string;
  body: string;
  classification?: ResponseClass;
  classificationReason?: string;
  complianceFlags: string[];
  gmailThreadId?: string;
  gmailMessageId?: string;
  createdBy: string;
  approvedAt?: string;
  sentAt?: string;
  receivedAt?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClosingTask {
  id: string;
  /** dealId + normalized title, unique */
  dedupeKey: string;
  dealId: string;
  title: string;
  kind: "document" | "question" | "objection" | "meeting" | "legal" | "follow_up" | "other";
  status: "open" | "done";
  due?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FundingTransaction {
  id: string;
  dealId: string;
  leadId: string;
  kind: "commitment" | "receipt";
  capitalClass: CapitalClass;
  fundingType: FundingType;
  amount: number;
  date: string;
  evidence: Evidence;
  createdAt: string;
}

export interface CompanyFact {
  text: string;
  verified: boolean;
}

export type ExemptionChoice = "undetermined" | "rule_506b" | "rule_506c" | "reg_cf" | "section_4a2" | "not_raising_securities";

export interface FundingSettings {
  id: "funding";
  targetUsd: number;
  /** ISO timestamp of the deadline */
  deadline: string;
  company: {
    studio: string;
    technology: string;
    founder: string;
    founderEmail?: string;
    deckUrl?: string;
    reelUrl?: string;
    facts: CompanyFact[];
  };
  outreach: {
    requireApproval: true;
    dailySendLimit: number;
    followUpAfterDays: number[];
    maxFollowUps: number;
  };
  compliance: {
    exemption: ExemptionChoice;
    counselReviewed: boolean;
    notes?: string;
  };
  scout: { cursor: number; maxSearchesPerRun: number };
  commander?: CommanderBrief;
  updatedAt: string;
}

export interface CommanderAction {
  priority: number;
  title: string;
  detail: string;
  leadId?: string;
  dealId?: string;
  kind: "reply" | "approve" | "close" | "follow_up" | "unblock" | "research" | "compliance" | "setup";
}
export interface CommanderBrief {
  at: string;
  phase: { key: string; label: string; focus: string[] };
  targets: { label: string; target: number; actual: number }[];
  actions: CommanderAction[];
  alerts: string[];
  queued: string[];
}
