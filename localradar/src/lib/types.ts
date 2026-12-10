/** Shared domain types. Google content is only held in memory for the session. */

export type DataMode = "demo" | "live";

export type LatLng = { lat: number; lng: number };

export type BusinessStatus = "OPERATIONAL" | "CLOSED_TEMPORARILY" | "CLOSED_PERMANENTLY" | "UNKNOWN";

/** "listed" means Google returned a websiteUri; "not_listed" means it returned none.
 * "not_requested" means the field mask did not ask for it. Neither "not_listed" nor
 * "not_requested" proves the business has no website. */
export type WebsiteState = "listed" | "not_listed" | "not_requested";

export type Business = {
  /** Google place ID, or `demo-…` for synthetic records. */
  id: string;
  source: "google" | "demo";
  name: string;
  location: LatLng;
  address?: string;
  primaryType?: string;
  primaryTypeLabel?: string;
  types: string[];
  /** Category library id this business was matched to (by ATLAS). */
  categoryId?: string;
  rating?: number;
  userRatingCount?: number;
  website?: string;
  websiteState: WebsiteState;
  phone?: string;
  phoneState: "listed" | "not_listed" | "not_requested";
  /** Owner / contact name. Google Places never returns this: it is only present on
   * synthetic demo records or when the user entered it themselves. Never inferred. */
  ownerName?: string;
  /** Contact email. Same rule as ownerName: demo records or user-entered only. */
  email?: string;
  /** Where ownerName/email came from, when either is present. */
  contactSource?: "demo" | "you";
  status: BusinessStatus;
  openNow?: boolean;
  googleMapsUri?: string;
  /** Photo resource names (live) — fetched through /api/places/photo on demand. */
  photoNames?: string[];
  photoAttributions?: string[];
  /** Distance from the search origin, metres (computed client-side). */
  distanceM?: number;
  retrievedAt: string;
  /** How it was found: nearby type search or text search. */
  method: "nearby" | "text" | "demo";
  /** Scan that produced it. */
  scanId: string;
};

export type BusinessDetails = {
  id: string;
  source: "google" | "demo";
  name: string;
  address?: string;
  phone?: string;
  internationalPhone?: string;
  website?: string;
  googleMapsUri?: string;
  rating?: number;
  userRatingCount?: number;
  status: BusinessStatus;
  weekdayHours?: string[];
  openNow?: boolean;
  photoNames?: string[];
  photoAttributions?: string[];
  primaryTypeLabel?: string;
  editorialSummary?: string;
  retrievedAt: string;
};

export type WebsiteCheck = {
  url: string;
  checkedAt: string;
  reachable: boolean;
  status?: number;
  https: boolean;
  finalUrl?: string;
  responseMs?: number;
  hasViewport?: boolean;
  hasTitle?: boolean;
  /** Copyright year found in the page footer, if any. */
  copyrightYear?: number;
  error?: string;
  source: "independent-check" | "demo";
};

export type AgentId = "scout" | "atlas" | "hunter" | "analyst" | "archivist" | "commander";

export type AgentState =
  | "idle"
  | "searching"
  | "analyzing"
  | "waiting_approval"
  | "rate_limited"
  | "completed"
  | "failed";

export type PipelineStage =
  | "discovered"
  | "saved"
  | "researching"
  | "contacted"
  | "interested"
  | "proposal_sent"
  | "closed"
  | "not_interested";

export const PIPELINE_STAGES: { id: PipelineStage; label: string }[] = [
  { id: "discovered", label: "Discovered" },
  { id: "saved", label: "Saved" },
  { id: "researching", label: "Researching" },
  { id: "contacted", label: "Contacted" },
  { id: "interested", label: "Interested" },
  { id: "proposal_sent", label: "Proposal sent" },
  { id: "closed", label: "Closed" },
  { id: "not_interested", label: "Not interested" },
];

export type SearchParams = {
  /** Human label of the origin, e.g. "Chino, CA". */
  locationLabel: string;
  center: LatLng;
  radiusMiles: number;
  categoryIds: string[];
  customKeywords: string[];
  /** Optional free-text query (global search / commander). */
  textQuery?: string;
};

export type Filters = {
  minRating: number;
  minReviews: number;
  website: "any" | "listed" | "not_listed";
  phone: "any" | "listed" | "not_listed";
  status: "any" | "operational" | "closed";
  openNow: boolean;
  maxDistanceMiles: number | null;
  minPriority: number;
  hiddenCategories: string[];
  subcategories: string[];
};

export const DEFAULT_FILTERS: Filters = {
  minRating: 0,
  minReviews: 0,
  website: "any",
  phone: "any",
  status: "any",
  openNow: false,
  maxDistanceMiles: null,
  minPriority: 0,
  hiddenCategories: [],
  subcategories: [],
};

export type SortKey = "distance" | "rating" | "name" | "priority" | "reviews";

export type UsageSnapshot = {
  today: { requests: number; cost: number };
  month: { requests: number; cost: number };
  bySku: Record<string, { requests: number; cost: number }>;
  daily: { date: string; cost: number; requests: number }[];
  limits: BudgetSettings;
  /** Where the ledger lives. */
  store: "supabase" | "file" | "memory";
};

export type BudgetSettings = {
  dailyBudget: number;
  monthlyBudget: number;
  maxRequestsPerScan: number;
  /** Minimum milliseconds between Google requests from this server. */
  throttleMs: number;
};

export const DEFAULT_BUDGET: BudgetSettings = {
  dailyBudget: 5,
  monthlyBudget: 25,
  maxRequestsPerScan: 6,
  throttleMs: 250,
};

/** A contact the user typed in for a business (keyed by place ID). User-generated data,
 * like notes — never taken from Google. */
export type Contact = { placeId: string; ownerName?: string; email?: string; updatedAt: string };

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
