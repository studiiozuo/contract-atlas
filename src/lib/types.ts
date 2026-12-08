// Core domain types for Contract Atlas.
// Everything persisted goes through the store (src/lib/db) as JSON documents keyed by id.

export type BuyerType = "federal" | "defense" | "state" | "municipal" | "corporate" | "international";

/**
 * How much we actually know about an opportunity. These classes are never mixed in KPIs.
 * - verified_open: an open solicitation confirmed on an official source (e.g. SAM.gov active notice).
 * - supplier_registration: a buyer runs a supplier/vendor program. NOT an open contract.
 * - prospect_lead: a possible sales lead found by research; unverified.
 * - predicted: a forecast (e.g. likely renewal from historical awards). Not an existing contract.
 */
export type VerificationClass = "verified_open" | "supplier_registration" | "prospect_lead" | "predicted";

export type OpportunityStatus = "open" | "closed" | "cancelled" | "awarded" | "unknown";

export type NoticeType =
  | "solicitation"
  | "combined_synopsis"
  | "presolicitation"
  | "sources_sought"
  | "rfi"
  | "special_notice"
  | "award_notice"
  | "supplier_program"
  | "lead"
  | "forecast"
  | "other";

export type ComplianceStatus = "verified_compliant" | "pending_verification" | "not_compliant" | "not_applicable";

export type CompetitionLevel = "low" | "medium" | "high" | "unknown";

export const PIPELINE_STAGES = [
  "Discovered",
  "Initial screening",
  "Under analysis",
  "Eligibility verification",
  "Supplier sourcing",
  "Quotation requested",
  "Financial review",
  "Bid/no-bid decision",
  "Proposal preparation",
  "Ready for submission",
  "Submitted",
  "Evaluation",
  "Negotiation",
  "Awarded",
  "Lost",
  "Fulfillment",
  "Invoiced",
  "Payment received",
  "Completed",
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export interface Citation {
  documentId?: string;
  documentName?: string;
  section?: string;
  quote?: string;
  /** true when the quote was found verbatim in the stored document text */
  quoteVerified?: boolean;
  url?: string;
}

export interface Requirement {
  id: string;
  text: string;
  mandatory: boolean;
  category:
    | "registration"
    | "certification"
    | "set_aside"
    | "past_performance"
    | "insurance"
    | "bonding"
    | "security"
    | "domestic_sourcing"
    | "technical"
    | "delivery"
    | "pricing"
    | "submission"
    | "other";
  compliance: ComplianceStatus;
  complianceNote?: string;
  citation?: Citation;
}

export interface SourceDocument {
  id: string;
  name: string;
  url?: string;
  kind: "solicitation" | "sow" | "pws" | "amendment" | "pricing" | "evaluation" | "attachment" | "other";
  /** Extracted plain text (public documents only). Used for RAG + citation verification. */
  text?: string;
  addedAt: string;
}

export interface MoneyValue {
  amount: number;
  /** ceiling = contract max; obligated = funds actually obligated; estimate = our or buyer estimate */
  basis: "ceiling" | "obligated" | "estimate" | "published_award" | "unknown";
  note?: string;
}

export interface FinancialInputs {
  units?: number;
  unitPrice?: number; // our bid price per unit
  /** used when units/unitPrice don't apply (services) */
  revenueOverride?: number;
  unitCost?: number; // supplier/material cost per unit
  supplierQuoteId?: string;
  supplierQuoteVerified: boolean;
  laborCost: number;
  transportCost: number;
  insuranceCost: number;
  bondingCost: number;
  complianceCost: number;
  adminCost: number;
  contingencyPct: number; // of direct costs, e.g. 0.05
  financingRateAnnual: number; // e.g. 0.12
  pursuitCost: number;
  awardProbability: number; // 0..1, user/analyst estimate, NOT the score
  awardProbabilityBasis?: string;
  durationMonths: number;
  supplierLeadTimeDays: number;
  supplierDepositPct: number; // 0..1 paid when order placed
  supplierPaymentTermsDays: number; // balance due after delivery
  buyerPaymentTermsDays: number; // e.g. 30 (Prompt Payment Act baseline for federal)
  invoiceLagDays: number;
}

export interface ScoringSignals {
  competition: CompetitionLevel;
  incumbentKnown?: boolean;
  expectedOffers?: number;
  hasVerifiedSupplier?: boolean;
  inHouseCapability?: boolean;
  /** analyst estimate of days needed to prepare a compliant response */
  prepDaysRequired?: number;
  buyerRepeatAwards?: number; // count of historical awards by buyer in this category
  buyerPaysReliably?: boolean | null;
  /** controlled/restricted content flagged by intake filters -> excluded from AI processing */
  restricted?: boolean;
  restrictedReason?: string;
}

export interface OpportunityTask {
  id: string;
  title: string;
  due?: string;
  done: boolean;
  agentId?: string;
  dependsOn?: string[];
}

export interface AuditEntry {
  at: string;
  actor: string; // "founder" | agent id
  action: string;
  detail?: string;
}

export interface Opportunity {
  id: string;
  title: string;
  solicitationNumber?: string;
  buyer: string;
  buyerType: BuyerType;
  subAgency?: string;
  militaryBranch?: string;
  placeOfPerformance?: string;
  state?: string;
  category: string;
  naics?: string;
  psc?: string;
  setAside?: string; // e.g. "SBA", "8A", "SDVOSBC", "WOSB", "HZC" or undefined for full & open
  contractType?: string;
  noticeType: NoticeType;
  verificationClass: VerificationClass;
  status: OpportunityStatus;
  postedDate?: string;
  deadline?: string;
  description: string;
  source: string; // "sam.gov" | "usaspending.gov" | "manual" | "web-research" | "sample"
  sourceUrl?: string;
  lastVerifiedAt?: string;
  discoveredAt: string;
  discoveredBy: string;
  publishedValue?: MoneyValue;
  financial: FinancialInputs;
  signals: ScoringSignals;
  requirements: Requirement[];
  documents: SourceDocument[];
  pipelineStage?: PipelineStage;
  pipelineEnteredAt?: string;
  assignedAgent?: string;
  tasks: OpportunityTask[];
  lossReason?: string;
  saved?: boolean;
  aiAnalysis?: AiAnalysis;
  audit: AuditEntry[];
  /** demo records shipped with the app. Shown with a SAMPLE badge and excluded from "verified" KPIs. */
  isSample?: boolean;
}

export interface AiAnalysis {
  generatedAt: string;
  model: string;
  buyerNeed: string;
  whyAttractive: string;
  canQualify: string;
  canFulfill: string;
  capitalRequired: string;
  potentialEarnings: string;
  primaryRisks: string[];
  nextActions: { action: string; agentId?: string; dueInDays?: number }[];
  missingInformation: string[];
}

export interface Credential {
  name: string;
  verified: boolean;
  expires?: string;
  note?: string;
}

export interface CompanyProfile {
  id: string;
  name: string;
  entityType: string;
  location: string;
  state?: string;
  industries: string[];
  naicsCodes: string[];
  productsServices: string;
  capabilities: string[];
  availableCash: number;
  maxWorkingCapital: number;
  employees: number;
  supplierRelationships: string[];
  serviceArea: string[]; // state codes or "NATIONWIDE"
  /** set-aside / socio-economic designations, e.g. "SBA" (small business), "8A", "WOSB", "SDVOSB", "HUBZone" */
  designations: Credential[];
  certifications: Credential[];
  samRegistered: Credential;
  uei?: string;
  cageCode?: string;
  insurance: { generalLiability: number; professionalLiability: number; verified: boolean };
  bondingCapacity: number;
  pastPerformance: { title: string; customer: string; value: number; year: number; verified: boolean }[];
  productionCapacity: string;
  preferences: {
    minContractValue: number;
    maxContractValue: number;
    preferredBuyerTypes: BuyerType[];
    excludeKeywords: string[];
  };
  scoringProfileId?: string;
  updatedAt: string;
}

export const SCORE_CATEGORIES = [
  { key: "capability", label: "Company capability alignment", max: 20 },
  { key: "eligibility", label: "Eligibility and compliance readiness", max: 15 },
  { key: "margin", label: "Estimated profit margin", max: 15 },
  { key: "workingCapital", label: "Working capital affordability", max: 15 },
  { key: "fulfillment", label: "Fulfillment feasibility", max: 10 },
  { key: "competition", label: "Competitive position", max: 10 },
  { key: "deadline", label: "Deadline and preparation feasibility", max: 5 },
  { key: "payment", label: "Payment terms and cash flow", max: 5 },
  { key: "buyer", label: "Buyer reliability and repeat potential", max: 5 },
] as const;
export type ScoreCategoryKey = (typeof SCORE_CATEGORIES)[number]["key"];

export interface ScoringProfile {
  id: string;
  name: string;
  /** points per category; must sum to 100 */
  weights: Record<ScoreCategoryKey, number>;
  /** margin that earns full points */
  targetMargin: number;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  quoteRequestMethod?: string;
  products: string[];
  naicsCodes: string[];
  location: string;
  state?: string;
  capacity?: string;
  leadTimeDays?: number;
  minimumOrder?: string;
  certifications: string[];
  experience?: string;
  verification: "unverified" | "contacted" | "verified";
  source: string;
  quotes: SupplierQuote[];
  communications: { at: string; channel: string; summary: string }[];
  isSample?: boolean;
}

export interface SupplierQuote {
  id: string;
  opportunityId?: string;
  item: string;
  unitPrice: number;
  quantity: number;
  leadTimeDays: number;
  validUntil?: string;
  receivedAt: string;
  /** true only when a written quote was received and stored */
  verified: boolean;
  documentRef?: string;
}

export type AgentStatus = "active" | "researching" | "analyzing" | "awaiting_approval" | "completed" | "paused" | "offline" | "error";

export interface AgentConfig {
  id: string;
  enabled: boolean;
  paused: boolean;
  monthlyBudgetUsd: number;
  schedule?: string; // cron expression (UTC)
  priorities: string[];
  updatedAt: string;
}

export interface AgentRun {
  id: string;
  agentId: string;
  task: string;
  input?: unknown;
  status: "queued" | "running" | "succeeded" | "failed" | "awaiting_approval" | "skipped";
  startedAt: string;
  finishedAt?: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  findings: number;
  error?: string;
  log: { at: string; level: "info" | "warn" | "error"; message: string }[];
  output?: unknown;
}

export interface Finding {
  id: string;
  agentId: string;
  runId?: string;
  at: string;
  kind: "opportunity" | "amendment" | "supplier" | "award" | "market" | "risk" | "subcontract" | "supplier_program" | "summary";
  title: string;
  detail: string;
  opportunityId?: string;
  sources: { label: string; url?: string }[];
  /** predictions are always labelled */
  isPrediction?: boolean;
  reviewed?: boolean;
}

export interface Approval {
  id: string;
  kind: "communication" | "proposal" | "submission" | "teaming_inquiry";
  agentId: string;
  opportunityId?: string;
  title: string;
  content: string;
  to?: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  decidedAt?: string;
  note?: string;
}

export interface ProposalDoc {
  id: string;
  opportunityId: string;
  kind: string;
  title: string;
  versions: { version: number; createdAt: string; author: string; markdown: string; flags: string[] }[];
  status: "draft" | "in_review" | "approved";
}

export interface ActiveContract {
  id: string;
  opportunityId?: string;
  title: string;
  buyer: string;
  awardedValue: number;
  startDate: string;
  endDate?: string;
  milestones: { id: string; title: string; due: string; done: boolean }[];
  invoices: { id: string; number: string; amount: number; issuedAt: string; dueAt: string; paidAt?: string; paidAmount?: number }[];
  costsIncurred: number;
  notes?: string;
  isSample?: boolean;
}

export interface AwardRecord {
  id: string;
  awardId: string;
  recipient: string;
  amount: number;
  agency: string;
  subAgency?: string;
  naics?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
  sourceUrl: string;
  fetchedAt: string;
}

export interface DailyReport {
  id: string;
  date: string;
  generatedAt: string;
  markdown: string;
  stats: Record<string, number>;
}

export interface Job {
  id: string;
  agentId: string;
  task: string;
  input?: unknown;
  status: "pending" | "running" | "done" | "failed";
  runAfter: string;
  attempts: number;
  createdAt: string;
  lastError?: string;
  runId?: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: Record<string, unknown>;
  createdAt: string;
}
