import type { AgentId } from "../types";

export interface AgentDef {
  id: AgentId;
  number: string;
  name: string;
  role: string;
  responsibilities: string[];
  tasks: { kind: string; label: string; scheduled?: boolean }[];
  defaultSchedule: string; // cron, UTC. "" = event-driven / on demand
  defaultDailyBudgetUsd: number;
  usesAi: "required" | "optional" | "none";
  shift: "morning" | "afternoon" | "all_day" | "evening" | "on_demand";
}

export const AGENTS: AgentDef[] = [
  { id: "coo", number: "01", name: "Chief Operating Officer", role: "Runs the daily operating cycle, budgets and executive report.", responsibilities: ["Assign agent tasks", "Track progress to 100 daily orders", "Enforce budgets", "Identify bottlenecks", "Pause failing workflows", "Daily executive report"], tasks: [{ kind: "coo.daily_cycle", label: "Daily operating cycle", scheduled: true }, { kind: "coo.report", label: "Executive report" }], defaultSchedule: "15 13 * * *", defaultDailyBudgetUsd: 1, usesAi: "optional", shift: "morning" },
  { id: "trend_radar", number: "02", name: "Trend Radar", role: "Finds and ranks commercially promising apparel trends with sources.", responsibilities: ["Seasonal retail calendar", "Etsy marketplace competition (API)", "Web research (Claude web search)", "Rank by demand, competition, seasonality, profit, organic potential, IP risk"], tasks: [{ kind: "trend.scan", label: "Scan trends", scheduled: true }], defaultSchedule: "0 13 * * *", defaultDailyBudgetUsd: 1, usesAi: "optional", shift: "morning" },
  { id: "collection_strategist", number: "03", name: "Collection Strategist", role: "Turns trends into cohesive collections with branding systems.", responsibilities: ["Collection names", "Palettes & typography", "Design concepts"], tasks: [{ kind: "collection.plan", label: "Plan collection" }], defaultSchedule: "", defaultDailyBudgetUsd: 0.5, usesAi: "optional", shift: "morning" },
  { id: "design_studio", number: "04", name: "AI Graphic Design Studio", role: "Generates original print-ready artwork and revisions.", responsibilities: ["Concepts (Claude) + procedural vector rendering", "Transparent 300-DPI PNG at the garment's print area", "Revisions as new versions", "Variations"], tasks: [{ kind: "design.generate", label: "Generate artwork" }, { kind: "design.revise", label: "Revise design" }], defaultSchedule: "", defaultDailyBudgetUsd: 4, usesAi: "optional", shift: "morning" },
  { id: "quality_control", number: "05", name: "Quality Control", role: "Inspects every file for print readiness and IP risk.", responsibilities: ["Resolution & DPI", "Transparency & edges", "Spelling", "Garment contrast", "Duplicates", "IP screen"], tasks: [{ kind: "design.qc", label: "Inspect design" }], defaultSchedule: "", defaultDailyBudgetUsd: 1, usesAi: "optional", shift: "morning" },
  { id: "mockup_studio", number: "06", name: "Product Mockup Studio", role: "Builds garment mockups and imports authorized photo/video assets.", responsibilities: ["Front/back flat mockups at true print scale", "White-background product image", "Close-up", "Colour previews", "Imports Higgsfield lifestyle/video assets"], tasks: [{ kind: "design.mockups", label: "Render mockups" }], defaultSchedule: "", defaultDailyBudgetUsd: 0, usesAi: "none", shift: "morning" },
  { id: "merchandising", number: "07", name: "Product Merchandising", role: "Prepares complete commercial product records.", responsibilities: ["SKU & variants", "Costs, price & contribution", "Description & SEO", "Size chart"], tasks: [{ kind: "product.prepare", label: "Prepare product" }], defaultSchedule: "", defaultDailyBudgetUsd: 1, usesAi: "optional", shift: "afternoon" },
  { id: "publishing", number: "08", name: "Multichannel Publishing", role: "Publishes approved, mapped products to Etsy, WooCommerce and Shopify.", responsibilities: ["Platform-specific listings", "Pre-publish validation", "Idempotent publishing", "Live URL retrieval"], tasks: [{ kind: "listing.publish", label: "Publish listing" }, { kind: "listing.pause", label: "Pause listing" }], defaultSchedule: "", defaultDailyBudgetUsd: 0, usesAi: "none", shift: "afternoon" },
  { id: "fulfillment", number: "09", name: "Tapstitch Fulfillment", role: "Supplier mapping, order sync and fulfillment monitoring.", responsibilities: ["Garment catalog", "Assisted Tapstitch setup queue", "Order sync from storefronts", "Tracking & exceptions", "Duplicate-order prevention"], tasks: [{ kind: "orders.sync", label: "Sync orders", scheduled: true }], defaultSchedule: "0 * * * *", defaultDailyBudgetUsd: 0, usesAi: "none", shift: "all_day" },
  { id: "marketing", number: "10", name: "Organic Marketing", role: "Creates organic content with tracked links for approval.", responsibilities: ["TikTok / Shorts scripts", "Pinterest pins", "SEO blog articles", "Captions", "Email to consenting customers"], tasks: [{ kind: "marketing.generate", label: "Generate content" }, { kind: "marketing.daily", label: "Daily content run", scheduled: true }], defaultSchedule: "0 16 * * *", defaultDailyBudgetUsd: 2, usesAi: "optional", shift: "afternoon" },
  { id: "sales_intel", number: "11", name: "Sales Intelligence", role: "Analyzes real commerce data and recommends where to invest.", responsibilities: ["Daily metrics", "Bestsellers by design/collection/colour", "Contribution profit", "Recommendations"], tasks: [{ kind: "sales.analyze", label: "Analyze sales", scheduled: true }], defaultSchedule: "30 2 * * *", defaultDailyBudgetUsd: 1, usesAi: "optional", shift: "evening" },
  { id: "customer_experience", number: "12", name: "Customer Experience", role: "Drafts replies to customer inquiries and escalates sensitive cases.", responsibilities: ["Order status / shipping / sizing replies", "Escalate refunds, disputes, unusual requests", "Protect customer data"], tasks: [{ kind: "cx.triage", label: "Triage inquiries", scheduled: true }], defaultSchedule: "0 */3 * * *", defaultDailyBudgetUsd: 1, usesAi: "optional", shift: "all_day" },
];

export const agentById = (id: string) => AGENTS.find((a) => a.id === id);
export const agentForKind = (kind: string) => AGENTS.find((a) => a.tasks.some((t) => t.kind === kind));
