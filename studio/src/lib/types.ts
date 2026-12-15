// Domain model. The TypeScript types are the schema of record for each row's `data` document;
// relational keys (company_id, contract_id, …) are also promoted to real columns in Postgres
// (see supabase/migrations and src/lib/db/tables.ts).

/** How much a value can be trusted. Every fact shown in the UI carries one of these. */
export type Provenance = "verified" | "ai_interpretation" | "estimate" | "unverified" | "demo";
export type Confidence = "high" | "medium" | "low";

export const PIPELINE_STAGES = [
  "new",
  "researching",
  "qualified",
  "contact_identified",
  "outreach_drafted",
  "contacted",
  "responded",
  "meeting_booked",
  "proposal_sent",
  "negotiating",
  "contract_signed",
  "production_started",
  "completed",
  "renewal_opportunity",
  "closed_lost",
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];
export const STAGE_LABEL: Record<PipelineStage, string> = {
  new: "Newly discovered",
  researching: "Researching",
  qualified: "Qualified",
  contact_identified: "Contact identified",
  outreach_drafted: "Outreach drafted",
  contacted: "Contacted",
  responded: "Responded",
  meeting_booked: "Meeting booked",
  proposal_sent: "Proposal sent",
  negotiating: "Negotiating",
  contract_signed: "Contract signed",
  production_started: "Production started",
  completed: "Completed",
  renewal_opportunity: "Renewal opportunity",
  closed_lost: "Closed lost",
};
/** Rough probability of closing at each stage, used only for the weighted pipeline forecast. */
export const STAGE_PROBABILITY: Record<PipelineStage, number> = {
  new: 0.01, researching: 0.02, qualified: 0.05, contact_identified: 0.07, outreach_drafted: 0.08, contacted: 0.1,
  responded: 0.2, meeting_booked: 0.35, proposal_sent: 0.5, negotiating: 0.7, contract_signed: 1, production_started: 1,
  completed: 1, renewal_opportunity: 0.4, closed_lost: 0,
};

export const INDUSTRIES = [
  "AI startups",
  "Technology companies",
  "SaaS companies",
  "Advertising agencies",
  "Marketing agencies",
  "Music labels",
  "Independent recording artists",
  "YouTube creators",
  "Educational platforms",
  "Corporate training companies",
  "Financial technology companies",
  "Fashion brands",
  "E-commerce brands",
  "Gaming companies",
  "Entertainment studios",
  "Podcast networks",
  "Crowdfunding campaigns",
  "Nonprofit organizations",
] as const;
export type Industry = (typeof INDUSTRIES)[number] | string;

export interface SocialLink {
  platform: "youtube" | "tiktok" | "linkedin" | "instagram" | "facebook" | "x" | "other";
  url: string;
}

export interface Company {
  id: string;
  name: string;
  /** normalized registrable host, e.g. "acme.com" — unique */
  domain: string;
  website: string;
  logoUrl?: string;
  industry: Industry;
  country?: string;
  state?: string;
  city?: string;
  description?: string;
  descriptionSource?: Provenance;
  /** e.g. "11-50" — only when it came from a verifiable source */
  sizeVerified?: string;
  sizeSource?: string;
  socialLinks: SocialLink[];
  stage: PipelineStage;
  score?: number;
  tier?: Tier;
  estimatedValueUsd?: number;
  recurringMonthlyUsd?: number;
  recurringPotential?: "high" | "medium" | "low";
  recommendedPackageId?: string;
  animationOpportunity?: string;
  animationOpportunitySource?: Provenance;
  portfolioMatches?: { projectId: string; score: number; why: string[] }[];
  buyingIntent?: "confirmed" | "speculative" | "none";
  nextAction?: string;
  confidence: Confidence;
  lastVerifiedAt?: string;
  discoveredAt: string;
  discoveredBy: string; // agent id, "manual" or "campaign"
  campaignId?: string;
  sources: string[];
  /** last time each agent researched this company (prevents redundant research) */
  checkedAt?: Record<string, string>;
  notes?: string;
  demo?: boolean;
  updatedAt: string;
}

export interface Contact {
  id: string;
  companyId: string;
  name: string;
  title: string;
  roleCategory?: "executive" | "marketing" | "creative" | "music" | "agency" | "other";
  email?: string;
  emailSource?: string; // URL where the email was publicly listed
  profileUrl?: string;
  contactPageUrl?: string;
  source: string;
  verification: "verified" | "unverified";
  demo?: boolean;
  createdAt: string;
}

export interface IndustryRow {
  id: string;
  name: string;
  fitWeight: number; // 0..1 compatibility with animation services
  recurringWeight: number; // 0..1 likelihood of recurring content
  categories: string[]; // relevant portfolio categories
}

export interface FundingEvent {
  id: string;
  companyId: string;
  /** "raised" = money actually raised; "offering_target" = a target (Reg CF / Reg A) — never counted as raised */
  kind: "raised" | "offering_target" | "launch" | "accelerator" | "hiring";
  round?: string;
  amountUsd?: number;
  announcedOn?: string;
  investors?: string[];
  sourceUrl: string;
  confidence: Confidence;
  provenance: Provenance;
  summary?: string;
  demo?: boolean;
  createdAt: string;
}

export interface BuyingSignal {
  id: string;
  companyId?: string;
  kind: "rfp" | "animation_request" | "video_request" | "hiring" | "campaign" | "freelance" | "music_video" | "education" | "other";
  classification: "confirmed" | "speculative";
  title: string;
  summary: string;
  evidence: string;
  sourceUrl: string;
  detectedAt: string;
  agentId: string;
  demo?: boolean;
}

export interface WebsiteAudit {
  id: string;
  companyId: string;
  url: string;
  fetchedAt: string;
  httpStatus: number;
  robotsAllowed: boolean;
  title?: string;
  metaDescription?: string;
  headings: string[];
  wordCount: number;
  videoEmbeds: string[];
  hasVideo: boolean;
  animationMentioned: boolean;
  socialLinks: SocialLink[];
  contactPages: string[];
  teamPages: string[];
  emailsFound: { email: string; pageUrl: string }[];
  productComplexityHints: string[];
  pagesFetched: string[];
  /** AI interpretation — labelled as such everywhere it is shown */
  interpretation?: {
    businessModel: string;
    products: string[];
    targetCustomers: string;
    brandIdentity: string;
    marketingQuality: string;
    contentQuality: string;
    productComplexity: "low" | "medium" | "high";
    storytellingOpportunities: string[];
    missingAnimationAssets: string[];
    opportunityReport: string;
  };
  interpretationBy?: "ai" | "rules";
  error?: string;
  demo?: boolean;
}

export interface SocialAudit {
  id: string;
  companyId: string;
  platform: SocialLink["platform"];
  url: string;
  dataSource: "youtube_api" | "link_only" | "manual" | "demo";
  followers?: number;
  postsLast30Days?: number;
  totalViews?: number;
  hasAnimation?: boolean;
  contentGaps: string[];
  notes: string;
  fetchedAt: string;
  demo?: boolean;
}

export interface CompetitorReport {
  id: string;
  companyId: string;
  competitors: { name: string; url?: string; usesAnimation?: boolean; notes: string }[];
  formats: string[];
  weaknesses: string[];
  recommendations: string[];
  sources: string[];
  generatedBy: "ai" | "manual" | "demo";
  createdAt: string;
  demo?: boolean;
}

export interface ResearchSource {
  id: string;
  companyId?: string;
  url: string;
  title: string;
  kind: "search_result" | "website" | "news" | "api" | "manual";
  agentId: string;
  retrievedAt: string;
  demo?: boolean;
}

export type Tier = "elite" | "immediate" | "high" | "qualified" | "nurture" | "low";
export interface ScoreCriterion {
  key: "compatibility" | "intent" | "budget" | "content" | "recurring" | "access" | "confidence";
  label: string;
  max: number;
  points: number;
  evidence: { text: string; source?: string; provenance: Provenance }[];
  missing: string[];
}
export interface LeadScore {
  id: string; // = companyId (latest score)
  companyId: string;
  total: number;
  tier: Tier;
  breakdown: ScoreCriterion[];
  computedAt: string;
  history: { at: string; total: number }[];
}

export interface CreativeConcept {
  id: string;
  companyId: string;
  title: string;
  storyline: string;
  creativeDirection: string;
  animationStyle: string;
  targetAudience: string;
  marketingObjective: string;
  characters: { name: string; description: string }[];
  episodes: number;
  episodeSeconds: number;
  distribution: string;
  budgetUsd: number;
  recurringStrategy: string;
  generatedBy: "ai" | "template" | "demo";
  createdAt: string;
  demo?: boolean;
}

export const PORTFOLIO_CATEGORIES = [
  "Bathtub CEOs",
  "Corporate storytelling",
  "Mythology adaptations",
  "Premium anime",
  "Urban storytelling",
  "Music entertainment",
  "Cinematic animation",
  "Branded episodic content",
  "Educational animation",
  "Product storytelling",
] as const;

export interface PortfolioProject {
  id: string;
  title: string;
  category: string;
  description: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  externalUrl?: string;
  tags: string[];
  industries: string[];
  styles: string[];
  kind: "demonstration" | "commissioned";
  clientName?: string;
  createdAt: string;
  demo?: boolean;
}

export interface Package {
  id: string;
  name: string;
  priceUsd: number;
  priceIsFloor?: boolean; // "$10,000+"
  items: string[];
  episodes: number;
  episodeSeconds: number;
  /** estimated production expense (AI tools, editing, voice, music, revisions) */
  estCostUsd: number;
  revisions: number;
}

export interface Proposal {
  id: string;
  companyId: string;
  conceptId?: string;
  packageId: string;
  title: string;
  lineItems: { label: string; amountUsd: number }[];
  priceUsd: number;
  estCostUsd: number;
  grossProfitUsd: number;
  marginPct: number;
  body: string; // markdown
  portfolioIds: string[];
  status: "draft" | "approved" | "sent" | "accepted" | "rejected";
  generatedBy: "ai" | "template";
  createdAt: string;
  approvedAt?: string;
  sentAt?: string;
  demo?: boolean;
}

export type OutreachChannel = "email" | "linkedin" | "contact_form" | "social";
export interface OutreachMessage {
  id: string;
  companyId: string;
  contactId?: string;
  channel: OutreachChannel;
  variant: "short" | "creative" | "executive";
  to?: string;
  subject?: string;
  body: string;
  status: "draft" | "approved" | "sent" | "rejected" | "blocked";
  checks: { rule: string; ok: boolean; note: string }[];
  generatedBy: "ai" | "template";
  createdAt: string;
  approvedAt?: string;
  sentAt?: string;
  provider?: string;
  providerId?: string;
  blockedReason?: string;
  demo?: boolean;
}

export interface Communication {
  id: string;
  companyId: string;
  contactId?: string;
  direction: "outbound" | "inbound" | "note";
  channel: OutreachChannel | "phone" | "meeting" | "other";
  summary: string;
  outcome?: "sent" | "responded" | "declined" | "unsubscribed" | "meeting" | "bounced" | "note";
  at: string;
  demo?: boolean;
}

export interface FollowUp {
  id: string;
  companyId: string;
  dueAt: string;
  note: string;
  status: "scheduled" | "done" | "cancelled";
  cancelReason?: string;
  auto?: boolean;
  createdAt: string;
  demo?: boolean;
}

export interface PipelineEntry {
  id: string; // = companyId
  companyId: string;
  stage: PipelineStage;
  valueUsd: number;
  history: { stage: PipelineStage; at: string }[];
  updatedAt: string;
  demo?: boolean;
}

export interface Contract {
  id: string;
  companyId: string;
  proposalId?: string;
  title: string;
  valueUsd: number;
  recurringMonthlyUsd?: number;
  signedOn: string;
  status: "active" | "completed" | "cancelled";
  demo?: boolean;
}
export interface Payment {
  id: string;
  contractId: string;
  companyId: string;
  amountUsd: number;
  receivedOn: string;
  note?: string;
  demo?: boolean;
}
export interface ProductionProject {
  id: string;
  contractId: string;
  companyId: string;
  title: string;
  episodes: number;
  status: "planned" | "in_production" | "review" | "delivered";
  dueOn?: string;
  costUsd: number;
  demo?: boolean;
}

export type AgentStatus = "active" | "researching" | "processing" | "awaiting_approval" | "completed" | "paused" | "error" | "offline";
export interface AgentTask {
  id: string;
  agentId: string;
  task: string;
  input?: Record<string, unknown>;
  status: "pending" | "running" | "done" | "failed" | "cancelled";
  runAfter: string;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  runId?: string;
  workflowId?: string;
  createdAt: string;
}
export interface AgentRun {
  id: string;
  agentId: string;
  task: string;
  input?: Record<string, unknown>;
  status: "running" | "succeeded" | "failed" | "skipped" | "awaiting_approval" | "stopped";
  startedAt: string;
  finishedAt?: string;
  recordsCreated: number;
  costUsd: number;
  tokensIn: number;
  tokensOut: number;
  log: { at: string; level: "info" | "warn" | "error"; message: string }[];
  summary?: string;
  error?: string;
}
export interface AgentErrorRow {
  id: string;
  agentId: string;
  runId: string;
  message: string;
  at: string;
}
export interface AgentConfig {
  id: string; // = agentId
  enabled: boolean;
  paused: boolean;
  schedule?: string; // cron (UTC); only honoured once the operator approves recurring runs
  monthlyBudgetUsd: number;
  dailyRunLimit: number;
  batchSize: number;
  stopRequested?: boolean;
}

export interface ApiUsage {
  id: string;
  provider: "anthropic" | "brave" | "youtube" | "resend" | "web";
  agentId?: string;
  units: number;
  costUsd: number;
  cached: boolean;
  detail: string;
  at: string;
}
export interface OperatingExpense {
  id: string;
  category: "software" | "ai_tools" | "infrastructure" | "contractor" | "advertising" | "other";
  description: string;
  amountUsd: number;
  incurredOn: string;
  recurring?: boolean;
  demo?: boolean;
}
export interface Suppression {
  id: string; // normalized value
  value: string;
  kind: "email" | "domain";
  reason: "unsubscribed" | "declined" | "bounced" | "manual" | "do_not_contact";
  addedAt: string;
}

export interface Campaign {
  id: string;
  prompt: string;
  parsed: {
    count: number;
    industries: string[];
    locations: string[];
    keywords: string[];
    requireFunding: boolean;
    lacking: string[]; // e.g. "animated product explainer"
    queries: string[];
  };
  parsedBy: "ai" | "rules";
  status: "draft" | "queued" | "running" | "completed" | "failed" | "cancelled";
  discovered: number;
  duplicates: number;
  costUsd: number;
  companyIds: string[];
  createdAt: string;
  finishedAt?: string;
  error?: string;
}

export interface SearchCacheRow {
  id: string; // hash of provider+query
  provider: string;
  query: string;
  results: { title: string; url: string; description: string; age?: string }[];
  fetchedAt: string;
}

export interface Activity {
  id: string;
  at: string;
  kind: "discovery" | "research" | "score" | "creative" | "proposal" | "outreach" | "crm" | "revenue" | "agent" | "system" | "security";
  message: string;
  companyId?: string;
  agentId?: string;
}

export interface Report {
  id: string;
  kind: "executive" | "revenue";
  date: string;
  markdown: string;
  metrics: Record<string, number>;
  recommendations?: string[];
  generatedBy: "ai" | "rules";
  createdAt: string;
}

export interface Settings {
  id: "settings";
  studioName: string;
  senderName: string;
  senderEmail: string;
  replyTo: string;
  postalAddress: string; // required in commercial email (CAN-SPAM)
  website: string;
  monthlyBudgetUsd: number;
  dailyPaidCallLimit: number;
  suspendOptionalWhenOverBudget: boolean;
  searchCacheHours: number;
  researchRefreshDays: number;
  packages: Package[];
  dailyTargets: { discovered: number; qualified: number; highPriority: number; concepts: number; proposals: number };
  workflowApproved: boolean;
  workflowApprovedAt?: string;
  workflowSchedule: string;
  followUpDays: number[];
  discovery: { countries: string[]; industries: string[]; sizes: string[]; keywords: string[] };
  aiModel?: string;
  updatedAt: string;
}
