// Domain model for Graphic Tee AI. Every persisted record has a string `id`.
// Records marked `demo: true` are clearly-labelled sample data and are excluded from real metrics.

export type ISO = string;

// ─────────────────────────────────────────────────────────────── users & access
export type Role = "owner" | "editor" | "viewer";
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  passwordHash?: string; // scrypt, never sent to the browser
  createdAt: ISO;
  disabled?: boolean;
}

// ─────────────────────────────────────────────────────────────── trends & collections
export type TrendSourceKind = "calendar" | "etsy_api" | "web_research" | "manual" | "sales_data";
export interface TrendSource {
  kind: TrendSourceKind;
  label: string;
  url?: string; // only URLs actually returned by a tool / API, or entered by the operator
  retrievedAt: ISO;
}
export interface TrendScores {
  demand: number; // 0-100
  competition: number; // 0-100 (higher = more crowded)
  audience: number;
  seasonality: number;
  profit: number;
  organic: number;
  ipRisk: number; // 0-100 (higher = riskier)
}
export interface Trend {
  id: string;
  title: string;
  category: string;
  summary: string;
  keywords: string[];
  scores: TrendScores;
  total: number; // weighted 0-100
  confidence: number; // 0-1
  sources: TrendSource[];
  researchedAt: ISO;
  status: "new" | "shortlisted" | "in_production" | "dismissed";
  peakWindow?: { start: string; end: string }; // MM-DD
  collectionId?: string;
  demo?: boolean;
}

export interface Palette {
  name: string;
  colors: string[]; // hex, first = primary ink
}
export interface Collection {
  id: string;
  name: string;
  category: string;
  description: string;
  branding: string;
  palette: Palette;
  typography: { display: string; secondary: string; notes: string };
  concepts: string[];
  trendId?: string;
  custom: boolean;
  createdAt: ISO;
  demo?: boolean;
}

// ─────────────────────────────────────────────────────────────── designs
export type DesignStatus =
  | "queued"
  | "generating"
  | "processing"
  | "quality_review"
  | "pending_approval"
  | "revision_requested"
  | "approved"
  | "rejected"
  | "supplier_mapping"
  | "ready_to_publish"
  | "publishing"
  | "published"
  | "failed";

export type ArtStyle =
  | "vintage_collegiate"
  | "racing"
  | "wildlife_badge"
  | "gym_block"
  | "finance_type"
  | "outdoor_heritage"
  | "motivational_stack"
  | "occupation_humor"
  | "pet_owner"
  | "minimal_line"
  | "premium_type"
  | "retro_sunset"
  | "comic_burst";

export type Placement = "front" | "back" | "chest";

/** Everything needed to (re)render artwork deterministically. */
export interface DesignConcept {
  headline: string;
  subline?: string;
  tagline?: string;
  year?: string;
  style: ArtStyle;
  palette: string[]; // ink colors
  motif?: string; // icon key understood by the art engine
  distress: number; // 0-1
  placement: Placement;
  targetGarmentColor: string; // hex of the garment it's designed for
  seed: number;
  notes?: string; // creative rationale
}

export interface QcCheck {
  id: string;
  label: string;
  passed: boolean;
  mandatory: boolean;
  detail: string;
}
export interface QcReport {
  score: number; // 0-100
  passed: boolean; // all mandatory checks passed
  checks: QcCheck[];
  ip: { status: "clear" | "review" | "flagged"; hits: string[]; note: string };
  inspectedAt: ISO;
  width: number;
  height: number;
  dpi: number | null;
  transparentPct: number;
  printInches: { w: number; h: number };
}

export interface MockupSet {
  front?: string; // asset ids
  back?: string;
  closeup?: string;
  flat?: string; // white-background product image
  colors?: Record<string, string>; // garment hex -> asset id
  lifestyle?: string[]; // imported (Higgsfield / photo) asset ids
  videos?: string[];
}

export interface DesignVersion {
  id: string;
  designId: string;
  number: number;
  createdAt: ISO;
  parentVersionId?: string;
  instruction?: string; // revision request that produced this version
  concept: DesignConcept;
  artworkAssetId?: string;
  artworkSha256?: string;
  mockups: MockupSet;
  qc?: QcReport;
  status: "queued" | "rendering" | "ready" | "failed";
  locked: boolean; // true once approved — never modified afterwards
  source: "procedural" | "ai_concept" | "imported";
  error?: string;
}

export interface Economics {
  productionCost: number;
  shippingCost: number;
  retailPrice: number;
  feesPct: number;
  contribution: number;
  costVerified: boolean; // true only if garment cost came from a verified supplier record
}

export interface Design {
  id: string;
  name: string;
  status: DesignStatus;
  collectionId?: string;
  trendId?: string;
  garmentId?: string;
  currentVersionId?: string;
  approvedVersionId?: string;
  versionCount: number;
  trendScore?: number;
  qualityScore?: number;
  ipStatus: "pending" | "clear" | "review" | "flagged";
  economics: Economics;
  productId?: string;
  tags: string[];
  prompt: string; // operator-editable creative brief
  revisionNote?: string;
  createdAt: ISO;
  updatedAt: ISO;
  createdBy: string;
  demo?: boolean;
}

export type ApprovalDecision = "approved" | "rejected" | "revision_requested";
export interface DesignApproval {
  id: string;
  designId: string;
  versionId: string;
  decision: ApprovalDecision;
  note?: string;
  actor: string;
  via: "session" | "token";
  tokenId?: string;
  artworkSha256?: string;
  at: ISO;
}

export interface ApprovalToken {
  id: string;
  scope: "design" | "queue";
  designId?: string;
  tokenHash: string; // sha256 of the secret; the secret itself is never stored
  createdAt: ISO;
  createdBy: string;
  expiresAt: ISO;
  revokedAt?: ISO;
  lastUsedAt?: ISO;
}

export interface Asset {
  id: string;
  kind: "artwork" | "mockup" | "import" | "video" | "export";
  label: string;
  mime: string;
  bytes: number;
  width?: number;
  height?: number;
  dpi?: number | null;
  sha256: string;
  storagePath: string;
  designId?: string;
  versionId?: string;
  source: string; // e.g. "procedural-engine", "higgsfield-import", "upload"
  createdAt: ISO;
}

// ─────────────────────────────────────────────────────────────── supplier & products
export type GarmentType = "standard_tee" | "heavyweight_tee" | "oversized_tee" | "hoodie" | "sweatpants";
export interface PrintArea {
  placement: Placement;
  widthIn: number;
  heightIn: number;
  dpi: number;
}
export interface SupplierProduct {
  id: string;
  supplier: "tapstitch";
  supplierProductId: string; // as shown in the Tapstitch dashboard; empty until the operator enters it
  name: string;
  garmentType: GarmentType;
  brandModel?: string;
  colors: { name: string; hex: string }[];
  sizes: string[];
  printAreas: PrintArea[];
  baseCost: number;
  shippingCost: number;
  sizeChart: { size: string; chestIn: number; lengthIn: number }[];
  verified: boolean; // operator confirmed against the live Tapstitch catalog
  verifiedAt?: ISO;
  verifiedBy?: string;
  sourceNote: string;
  updatedAt: ISO;
}

export interface SupplierMapping {
  id: string;
  designId: string;
  versionId: string;
  productId: string;
  garmentId: string;
  supplier: "tapstitch";
  status: "pending" | "assisted_setup" | "verified" | "failed";
  tapstitchProductRef?: string; // the operator-entered Tapstitch product / design reference
  channelsLinked: Channel[];
  placement: Placement;
  printFileAssetId?: string;
  instructions: string[];
  checks: { label: string; passed: boolean }[];
  verifiedAt?: ISO;
  verifiedBy?: string;
  notes?: string;
  createdAt: ISO;
}

export interface ProductVariant {
  sku: string;
  size: string;
  color: string;
  colorHex: string;
  price: number;
}
export interface Product {
  id: string;
  designId: string;
  versionId: string;
  garmentId: string;
  collectionId?: string;
  name: string;
  sku: string;
  status: "draft" | "supplier_mapping" | "ready_to_publish" | "publishing" | "published" | "paused";
  sizes: string[];
  colors: { name: string; hex: string }[];
  printLocations: Placement[];
  productionCost: number;
  shippingCost: number;
  retailPrice: number;
  feesPct: number;
  contribution: number;
  costVerified: boolean;
  description: string;
  seoKeywords: string[];
  sizeChart: SupplierProduct["sizeChart"];
  imageAssetIds: string[];
  variants: ProductVariant[];
  createdAt: ISO;
  updatedAt: ISO;
  demo?: boolean;
}

// ─────────────────────────────────────────────────────────────── channels
export type Channel = "shopify" | "woocommerce" | "etsy";
export interface ListingPayload {
  title: string;
  description: string;
  tags: string[];
  category: string;
  price: number;
  seoTitle?: string;
  seoDescription?: string;
  imageAssetIds: string[];
  sizes: string[];
  colors: string[];
  shippingNote: string;
  disclosures: string[];
}
export interface ChannelListing {
  id: string;
  productId: string;
  channel: Channel;
  status: "draft" | "validating" | "publishing" | "live" | "channel_draft" | "paused" | "failed";
  idempotencyKey: string;
  payload: ListingPayload;
  externalId?: string;
  liveUrl?: string; // only set from the channel's API response
  adminUrl?: string;
  validation: { label: string; passed: boolean; detail?: string }[];
  error?: string;
  attempts: number;
  publishedAt?: ISO;
  updatedAt: ISO;
  createdAt: ISO;
  demo?: boolean;
}

export interface StoreConnection {
  id: string; // integration key
  status: "not_configured" | "configured" | "verified" | "error";
  lastTestedAt?: ISO;
  detail?: string;
  account?: string; // shop name / site title returned by the API
}

// ─────────────────────────────────────────────────────────────── orders & fulfillment
export interface OrderItem {
  sku: string;
  title: string;
  quantity: number;
  unitPrice: number;
  productId?: string;
  designId?: string;
  size?: string;
  color?: string;
  mapped: boolean; // has a verified supplier mapping
}
export type OrderStatus = "paid" | "in_production" | "shipped" | "delivered" | "refunded" | "cancelled" | "exception";
export interface Order {
  id: string;
  channel: Channel;
  externalId: string;
  number: string;
  createdAt: ISO;
  customerLabel: string; // initials/city only — no PII stored
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
  status: OrderStatus;
  tracking: { carrier?: string; number?: string; url?: string }[];
  exceptions: string[];
  syncedAt: ISO;
  demo?: boolean;
}
export interface FulfillmentEvent {
  id: string;
  orderId: string;
  at: ISO;
  type: "received" | "routed_to_supplier" | "in_production" | "shipped" | "delivered" | "exception" | "note";
  detail: string;
  source: string; // which API reported it
}

// ─────────────────────────────────────────────────────────────── marketing & CX
export type MarketingChannel = "tiktok" | "pinterest" | "youtube_shorts" | "blog" | "email" | "seo";
export interface MarketingCampaign {
  id: string;
  name: string;
  goal: string;
  productIds: string[];
  collectionId?: string;
  createdAt: ISO;
  paidBudgetUsd: number; // always 0 unless operator explicitly authorises
}
export interface MarketingAsset {
  id: string;
  campaignId?: string;
  productId?: string;
  designId?: string;
  channel: MarketingChannel;
  format: string; // e.g. "design reveal video script", "pin", "blog article"
  title: string;
  body: string;
  hashtags: string[];
  link?: string; // trackable URL with UTM params
  mediaAssetIds: string[];
  status: "draft" | "pending_approval" | "approved" | "published" | "rejected";
  createdAt: ISO;
  generatedBy: "claude" | "template";
}

export interface CustomerInquiry {
  id: string;
  channel: Channel | "email";
  orderId?: string;
  subject: string;
  message: string;
  category: "order_status" | "shipping" | "sizing" | "returns" | "damaged" | "availability" | "refund" | "dispute" | "other";
  draftReply?: string;
  status: "new" | "drafted" | "escalated" | "sent" | "resolved";
  escalationReason?: string;
  createdAt: ISO;
  demo?: boolean;
}

// ─────────────────────────────────────────────────────────────── money
export type ExpenseCategory = "ai" | "generation" | "listing_fee" | "fulfillment" | "advertising" | "software" | "other";
export interface Expense {
  id: string;
  at: ISO;
  category: ExpenseCategory;
  amountUsd: number;
  agentId?: string;
  jobId?: string;
  note: string;
  verified: boolean; // from an invoice/API vs estimated
}
export interface Budgets {
  aiDailyUsd: number;
  aiMonthlyUsd: number;
  designsPerDay: number;
  listingFeesMonthlyUsd: number;
  adsMonthlyUsd: number; // default 0
  fulfillmentReserveUsd: number;
}
export interface SalesMetric {
  id: string; // YYYY-MM-DD
  date: string;
  orders: number;
  revenue: number;
  units: number;
  refunds: number;
  sessions?: number; // only when a channel reports it
  byChannel: Record<string, { orders: number; revenue: number; sessions?: number }>;
  computedAt: ISO;
}

// ─────────────────────────────────────────────────────────────── agents & jobs
export type AgentId =
  | "coo"
  | "trend_radar"
  | "collection_strategist"
  | "design_studio"
  | "quality_control"
  | "mockup_studio"
  | "merchandising"
  | "publishing"
  | "fulfillment"
  | "marketing"
  | "sales_intel"
  | "customer_experience";

export interface AgentConfig {
  id: AgentId;
  status: "active" | "paused" | "stopped";
  dailyBudgetUsd: number;
  schedule: string; // cron (UTC), empty = on demand only
  settings: Record<string, string | number | boolean>;
  updatedAt: ISO;
}

export type JobStatus = "pending" | "running" | "done" | "failed" | "cancelled";
export interface AgentTask {
  id: string;
  agentId: AgentId;
  kind: string;
  label: string;
  input: Record<string, unknown>;
  status: JobStatus;
  progress: { done: number; total: number; note?: string };
  attempts: number;
  maxAttempts: number;
  runAfter: ISO;
  createdAt: ISO;
  startedAt?: ISO;
  finishedAt?: ISO;
  leaseUntil?: ISO;
  error?: string;
  result?: Record<string, unknown>;
  costUsd: number;
  batchId?: string;
  idempotencyKey?: string;
  entity?: EntityRef;
}
export interface Batch {
  id: string;
  label: string;
  kind: string;
  taskIds: string[];
  createdAt: ISO;
  createdBy: string;
}

export interface EntityRef {
  kind: "design" | "product" | "order" | "trend" | "collection" | "listing" | "task" | "campaign" | "inquiry" | "agent";
  id: string;
}
export interface JobEvent {
  id: string;
  at: ISO;
  agentId?: AgentId;
  taskId?: string;
  type: string; // e.g. "design.generated"
  level: "info" | "success" | "warn" | "error";
  message: string;
  entity?: EntityRef;
  href?: string;
}
export interface Notification {
  id: string;
  at: ISO;
  kind: "design_ready" | "approval_required" | "revision_done" | "ready_to_publish" | "published" | "order" | "fulfillment_error" | "budget" | "milestone" | "system";
  title: string;
  body: string;
  links: { label: string; href: string }[];
  read: boolean;
}
export interface AuditLog {
  id: string;
  at: ISO;
  actor: string;
  action: string;
  entity?: EntityRef;
  detail?: string;
}

// ─────────────────────────────────────────────────────────────── settings
export interface FinanceAssumptions {
  retailPrice: number;
  productionCost: number;
  shippingCost: number;
  feesPct: number;
  dailyOrderTarget: number;
  conversionRate: number; // 0.025 = 2.5%
  refundRatePct: number;
  aiMonthlyCost: number;
  adsMonthly: number;
  fixedMonthly: number;
  fulfillmentDaysFloat: number; // days of production cost to keep in reserve
}
export interface AppSettings {
  id: "app";
  brandName: string;
  storefrontBaseUrl?: string;
  appOrigin?: string; // last seen deployment origin (used for absolute links from background jobs when APP_URL is unset)
  dailyOrderTarget: number;
  budgets: Budgets;
  permissions: {
    autoPublishApproved: boolean; // design approval does NOT publish unless this is on
    allowListingFees: boolean; // Etsy listing activation costs money
    allowPaidAds: boolean;
    allowAiGeneration: boolean;
  };
  finance: FinanceAssumptions;
  mobile: { autoAdvance: boolean; swipeGestures: boolean };
  approvalTokenHours: number;
  defaultGarmentId?: string;
  disclosures: { ai: string; production: string };
  updatedAt: ISO;
}
