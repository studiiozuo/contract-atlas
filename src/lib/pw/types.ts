// PixelSpun Workforce — domain types.
// Every persisted record carries `id`; the store namespaces records by environment (demo | live),
// so demonstration data can never mix with production data.

export type Env = "demo" | "live";
export type DepartmentId = "executive" | "sales" | "creative" | "engineering" | "intelligence" | "quality";
export type Marketplace = "fiverr" | "upwork" | "pixelspun" | "direct";
export type OperatingMode = "observation" | "supervised" | "authorized";
export type Role = "owner" | "admin" | "operator" | "viewer";

export type TaskKind = "research" | "data" | "design" | "development" | "automation" | "copy" | "sales" | "qa" | "delivery" | "planning" | "compliance" | "finance";

export type OpportunityCategory =
  | "website_development"
  | "graphic_design"
  | "ai_automation"
  | "social_media"
  | "video_production"
  | "seo"
  | "data_entry"
  | "research"
  | "copywriting"
  | "ecommerce"
  | "business_intelligence";

export interface Organization { id: string; name: string; createdAt: string }
export interface User { id: string; orgId: string; email: string; name: string; role: Role; createdAt: string }
export interface Department { id: DepartmentId; name: string; color: string; zone: string; paused: boolean }

export interface AgentBudget {
  dailyTokenBudget: number; // tokens per day
  costLimitUsd: number; // per task
  timeoutSec: number;
  maxRetries: number;
}

export interface Agent {
  id: string; // GROK-001 …
  name: string;
  title: string;
  department: DepartmentId;
  responsibilities: string[];
  skills: TaskKind[];
  categories: OpportunityCategory[];
  systemPrompt: string;
  promptVersion: number;
  tools: string[]; // approved tool registry (ids from TOOL_REGISTRY)
  permissions: string[]; // role-specific permissions; never derived from rank
  supervisorId: string | null;
  budget: AgentBudget;
  enabled: boolean; // billable worker active
  core: boolean; // one of the eight core agents
  custom?: boolean;
  paused: boolean;
  level: number;
  xp: number;
  avatarSeed: number;
  createdAt: string;
}

export type AgentState = "idle" | "researching" | "designing" | "developing" | "collaborating" | "quality_review" | "waiting_approval" | "error" | "completed" | "paused" | "offline";

export interface AgentEvent {
  id: string;
  agentId: string;
  type: "task_started" | "task_progress" | "task_completed" | "task_failed" | "awaiting_approval" | "collaborating" | "promoted" | "paused" | "resumed" | "achievement" | "message";
  state: AgentState;
  taskId?: string;
  projectId?: string;
  message: string;
  simulated: boolean; // true for demo/offline executions — never shown as real completed work
  at: string;
}

export interface AgentMemory { id: string; agentId: string; kind: "lesson" | "client_pref" | "template" | "note"; content: string; sourceTaskId?: string; at: string }
export interface AgentSkill { id: string; agentId: string; skill: TaskKind; proficiency: number }

export interface XpTransaction {
  id: string;
  agentId: string;
  amount: number;
  reason: XpReason;
  idempotencyKey: string; // unique per verified event — awarded once
  entityId: string;
  at: string;
}
export type XpReason =
  | "approved_research"
  | "approved_data"
  | "approved_design"
  | "approved_development"
  | "approved_automation"
  | "approved_task"
  | "qa_passed"
  | "client_acceptance"
  | "on_time_delivery"
  | "profitable_project"
  | "five_star_review"
  | "quality_failure"
  | "deadline_failure"
  | "budget_overrun"
  | "duplicate_deliverable"
  | "compliance_violation";

export interface AgentAchievement { id: string; agentId: string | null; badge: string; at: string; entityId?: string }
export interface AgentPromotion { id: string; agentId: string; fromLevel: number; toLevel: number; rank: string; at: string; seen: boolean }
export interface AgentWorkstation { id: string; agentId: string; tier: string; upgradedAt: string }
export interface AgentTraining {
  id: string;
  agentId: string;
  kind: "improvement" | "prompt_version" | "evaluation";
  title: string;
  detail: string;
  proposedPrompt?: string;
  status: "proposed" | "testing" | "approved" | "rejected" | "deployed";
  evalScore?: number;
  sourceTaskId?: string;
  at: string;
}

export type ComplianceStatus = "cleared" | "needs_review" | "blocked";

export interface Opportunity {
  id: string;
  marketplace: Marketplace;
  title: string;
  category: OpportunityCategory;
  budgetUsd: number;
  skills: string[];
  description: string;
  clientRequirements: string[];
  estHours: number;
  clientSignals: { paymentVerified?: boolean; rating?: number; hires?: number; spentUsd?: number };
  listingUrl: string;
  source: "manual_import" | "official_api" | "storefront" | "referral";
  complianceStatus: ComplianceStatus;
  complianceNotes: string[];
  assignedAgents: string[];
  saved: boolean;
  status: "new" | "qualified" | "dismissed" | "converted";
  discoveredAt: string;
}

export const UPWORK_STAGES = [
  "DISCOVERED",
  "QUALIFIED",
  "PROPOSAL_DRAFTED",
  "APPROVAL_REQUIRED",
  "SUBMITTED",
  "INTERVIEW",
  "CONTRACTED",
  "IN_PRODUCTION",
  "QUALITY_REVIEW",
  "DELIVERY_APPROVAL",
  "DELIVERED",
  "PAYMENT_CONFIRMED",
] as const;
export type PipelineStage = (typeof UPWORK_STAGES)[number];

export interface MarketplaceAccount { id: string; marketplace: Marketplace; handle: string; integration: "manual" | "official_api"; scopes: string[]; connected: boolean }

export interface Proposal {
  id: string;
  opportunityId: string;
  marketplace: Marketplace;
  agentId: string;
  coverLetter: string;
  priceUsd: number;
  connectsCost: number;
  portfolioItems: string[]; // only real portfolio entries from settings
  needsInput: string[]; // [NEEDS INPUT] gaps — never invented
  stage: PipelineStage;
  approvalId?: string;
  submittedAt?: string;
  outcome?: "won" | "lost" | "no_response";
  createdAt: string;
}

export interface Client { id: string; name: string; email?: string; marketplace: Marketplace; aiAssistanceAuthorized: boolean; confidential: boolean; createdAt: string }

export interface Contract {
  id: string;
  clientId: string;
  opportunityId?: string;
  proposalId?: string;
  marketplace: Marketplace;
  title: string;
  valueUsd: number;
  status: "pending_acceptance" | "active" | "completed" | "cancelled";
  signedAt?: string;
  dueAt?: string;
  milestones: { id: string; title: string; amountUsd: number; status: "pending" | "in_progress" | "submitted" | "approved" | "paid" }[];
  requirements?: string[];
  category?: OpportunityCategory;
  createdAt: string;
}

export type ProjectStage =
  | "received"
  | "requirements"
  | "authorization"
  | "estimating"
  | "planning"
  | "in_production"
  | "quality_review"
  | "revision"
  | "compiling"
  | "documentation"
  | "delivery_approval"
  | "delivered"
  | "paid"
  | "blocked"
  | "cancelled";

export interface Project {
  id: string;
  contractId?: string;
  orderId?: string;
  clientId: string;
  marketplace: Marketplace;
  title: string;
  category: OpportunityCategory;
  serviceTemplateId?: string;
  requirements: string[];
  stage: ProjectStage;
  priceUsd: number;
  estCostUsd: number;
  dueAt?: string;
  deliveredAt?: string;
  revisionCount: number;
  blockedReason?: string;
  portalToken: string;
  timeline: { at: string; stage: ProjectStage; note: string }[];
  createdAt: string;
}

export type TaskStatus = "pending" | "queued" | "running" | "awaiting_qa" | "approved" | "rejected" | "failed" | "cancelled" | "blocked";
export interface Task {
  id: string;
  projectId: string;
  kind: TaskKind;
  title: string;
  instructions: string;
  agentId: string | null;
  status: TaskStatus;
  attempts: number;
  maxAttempts: number;
  weight: number; // effort share, used for revenue attribution
  output?: string;
  outputSimulated?: boolean;
  costUsd: number;
  tokens: number;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  createdAt: string;
}
export interface TaskDependency { id: string; taskId: string; dependsOn: string }
export interface TaskAssignment { id: string; taskId: string; agentId: string; reason: string; at: string }
export interface TaskExecutionLog { id: string; taskId: string; agentId: string; attempt: number; level: "info" | "warn" | "error"; message: string; at: string }

export interface Deliverable { id: string; projectId: string; taskId?: string; kind: "intermediate" | "final" | "documentation"; title: string; content: string; contentHash: string; simulated: boolean; version: number; createdAt: string }

export interface QualityReview {
  id: string;
  projectId: string;
  taskId: string;
  reviewerAgentId: string;
  automated: { check: string; passed: boolean; detail: string }[];
  score: number; // 0–100
  passed: boolean;
  notes: string;
  at: string;
}

export type ApprovalKind =
  | "proposal_submission"
  | "contract_acceptance"
  | "client_message"
  | "final_delivery"
  | "purchase"
  | "api_overage"
  | "customer_deployment"
  | "confidential_access"
  | "permission_change"
  | "agent_activation"
  | "client_authorization"
  | "prompt_deployment"
  | "enable_live";

export interface Approval {
  id: string;
  kind: ApprovalKind;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  requestedBy: string; // agent id or "system"
  status: "pending" | "approved" | "rejected" | "changes_requested";
  decidedBy?: string;
  decisionNote?: string;
  entityId?: string;
  createdAt: string;
  decidedAt?: string;
}

export interface Order {
  id: string;
  serviceTemplateId: string;
  customerName: string;
  customerEmail: string;
  requirements: string;
  references: { name: string; size: number; dataUrl?: string }[];
  aiAssistanceConsent: boolean;
  quoteUsd: number;
  status: "quote" | "awaiting_payment" | "paid" | "in_production" | "delivered" | "cancelled";
  stripeSessionId?: string;
  projectId?: string;
  portalToken: string;
  messages: { from: "customer" | "pixelspun"; body: string; at: string }[];
  revisionRequests: { body: string; at: string }[];
  createdAt: string;
}

export interface Invoice { id: string; projectId?: string; contractId?: string; clientId: string; amountUsd: number; status: "draft" | "issued" | "paid" | "void"; issuedAt?: string; dueAt?: string }
export interface Payment {
  id: string;
  marketplace: Marketplace;
  projectId?: string;
  contractId?: string;
  orderId?: string;
  grossUsd: number;
  marketplaceFeeUsd: number;
  processingFeeUsd: number;
  status: "pending" | "confirmed" | "failed";
  reference: string; // Stripe payment intent / marketplace transaction id — required for "confirmed"
  verifiedBy: "stripe_webhook" | "manual_reconciliation" | "marketplace_api";
  payoutConfirmed: boolean;
  at: string;
}
export interface Refund { id: string; paymentId: string; amountUsd: number; reason: string; at: string }
export type ExpenseCategory = "api" | "hosting" | "software" | "human_labor" | "marketplace_connects" | "other";
export interface Expense { id: string; category: ExpenseCategory; amountUsd: number; description: string; approvalId?: string; at: string }
export interface ApiUsage { id: string; agentId: string; taskId?: string; provider: "xai" | "higgsfield" | "other"; model: string; inputTokens: number; outputTokens: number; costUsd: number; simulated: boolean; at: string }
export interface RevenueTransaction { id: string; type: "collected" | "refund" | "marketplace_fee" | "processing_fee"; amountUsd: number; paymentId?: string; projectId?: string; at: string }

export interface HeadquartersUpgrade { id: string; level: number; name: string; verifiedRevenueUsd: number; at: string; seen: boolean }

export interface IntegrationRecord {
  id: string; // xai, stripe, redis, supabase, n8n, higgsfield, fiverr, upwork, email
  enabled: boolean;
  secretEnc?: string; // AES-256-GCM, never sent to the browser
  config: Record<string, string>;
  lastTest?: { at: string; ok: boolean; detail: string };
}

export interface SystemSettings {
  id: "settings";
  mode: OperatingMode;
  globalPause: boolean;
  dailyApiCapUsd: number;
  apiCapOverrides: Record<string, number>; // date (YYYY-MM-DD) => approved extra USD
  revenueTargetDaily: number;
  fees: { fiverrPct: number; upworkPct: number; upworkConnectUsd: number; stripePct: number; stripeFixedUsd: number };
  humanReviewCapacityPerWeek: number;
  portfolio: { title: string; url: string; description: string }[]; // real portfolio entries only
  qualifications: string[]; // real, operator-supplied qualifications only
  automationScopes: string[]; // explicitly enabled authorized-automation scopes
  liveEnabled: boolean;
  liveEnabledAt?: string;
  maxRevisions: number;
}

export interface Notification {
  id: string;
  type: "opportunity" | "proposal" | "order" | "task" | "qa_failure" | "approval" | "payment" | "milestone" | "promotion" | "hq_upgrade" | "budget" | "error";
  title: string;
  body: string;
  href?: string;
  read: boolean;
  at: string;
}

export interface AuditLog { id: string; actor: string; action: string; entity: string; entityId?: string; detail?: string; at: string }

export interface Job {
  id: string;
  type: "execute_task" | "advance_project" | "score_opportunity" | "draft_proposal";
  payload: Record<string, string>;
  idempotencyKey: string;
  status: "queued" | "leased" | "succeeded" | "failed" | "dead";
  attempts: number;
  maxAttempts: number;
  runAfter: string;
  leaseUntil?: string;
  lastError?: string;
  createdAt: string;
  finishedAt?: string;
}
