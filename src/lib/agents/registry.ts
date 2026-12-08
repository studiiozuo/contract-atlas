// The 18 specialised agents. This file is the single source of truth for each agent's role,
// authorised tools, I/O contract, default schedule, budget and source-verification rule.
// Execution lives in ./handlers.ts; the runner (./runner.ts) records every run.

export type Requirement = "ai" | "sam" | "usaspending" | "web" | "profile";
export type Division = "command" | "government" | "corporate" | "financial" | "supplier" | "proposal";

export interface AgentDefinition {
  id: string;
  number: string;
  name: string;
  division: Division;
  role: string;
  responsibilities: string[];
  tools: string[];
  input: string;
  output: string;
  requires: Requirement[];
  defaultSchedule?: string; // cron (UTC)
  defaultBudgetUsd: number; // monthly
  verification: string;
  /** tasks the founder can trigger from the Agent Center */
  tasks: { id: string; label: string; needsOpportunity?: boolean }[];
  avatar: { initials: string; hue: number };
}

export const AGENTS: AgentDefinition[] = [
  {
    id: "atlas-commander", number: "01", name: "Atlas Commander", division: "command",
    role: "Chief orchestration agent",
    responsibilities: ["Coordinate all agents", "Allocate and route tasks", "Monitor performance & bottlenecks", "Produce executive summaries and the daily report"],
    tools: ["job-queue", "all agent read APIs", "claude.structured"],
    input: "{ date?: string }", output: "DailyReport + Finding(kind=summary)",
    requires: ["profile"], defaultSchedule: "15 11 * * *", defaultBudgetUsd: 40,
    verification: "Summaries may only cite stored, sourced records.",
    tasks: [{ id: "daily-cycle", label: "Run daily intelligence cycle" }, { id: "daily-report", label: "Generate daily report only" }, { id: "rescore", label: "Re-score all opportunities" }],
    avatar: { initials: "AC", hue: 210 },
  },
  {
    id: "federal-scout", number: "02", name: "Federal Scout", division: "government",
    role: "Discover active federal solicitations on SAM.gov",
    responsibilities: ["Query SAM.gov by profile NAICS", "Extract solicitation numbers, agencies, deadlines, set-asides, documents", "Mark only active solicitations with future deadlines as verified open"],
    tools: ["sam.gov opportunities API"],
    input: "{ daysBack?: number, naics?: string[] } | search: { keywords?: string[], daysBack?: number }", output: "Opportunity[] (source=sam.gov)",
    requires: ["sam", "profile"], defaultSchedule: "0 10 * * *", defaultBudgetUsd: 0,
    verification: "Every record links to its SAM.gov notice; lastVerifiedAt set on each import.",
    tasks: [{ id: "scan", label: "Import matches from the SAM.gov feed" }, { id: "search", label: "Search SAM.gov by keyword (last 90 days)" }],
    avatar: { initials: "FS", hue: 200 },
  },
  {
    id: "defense-scout", number: "03", name: "Defense Scout", division: "government",
    role: "Discover public, non-sensitive DoD procurement",
    responsibilities: ["Filter SAM.gov notices to DoD components", "Prioritise commercial categories (apparel, IT, printing, facilities, logistics, training, construction)", "Screen out classified, weapons and export-controlled work"],
    tools: ["sam.gov opportunities API", "restricted-content screen"],
    input: "{ daysBack?: number }", output: "Opportunity[] (buyerType=defense)",
    requires: ["sam", "profile"], defaultSchedule: "10 10 * * *", defaultBudgetUsd: 0,
    verification: "Restricted notices are stored as restricted and never sent to an AI model.",
    tasks: [{ id: "scan", label: "Import DoD matches from the SAM.gov feed" }],
    avatar: { initials: "DS", hue: 150 },
  },
  {
    id: "state-scout", number: "04", name: "State Scout", division: "government",
    role: "Monitor state procurement portals",
    responsibilities: ["Research open bids on official state portals (CA, TX, FL, NY, AZ, NV, WA, IL first)", "Keep every result as an unverified lead until confirmed on the portal"],
    tools: ["claude.web_search (official .gov domains)", "claude.structured"],
    input: "{ states?: string[] }", output: "Opportunity[] (verificationClass=prospect_lead)",
    requires: ["ai", "profile"], defaultSchedule: "30 12 * * 1,4", defaultBudgetUsd: 25,
    verification: "Only URLs actually returned by the search tool are stored; results stay leads until the founder verifies.",
    tasks: [{ id: "scan", label: "Research state portals" }],
    avatar: { initials: "SS", hue: 260 },
  },
  {
    id: "municipal-scout", number: "05", name: "Municipal Scout", division: "government",
    role: "Monitor cities, counties, schools, universities, airports, transit and utilities",
    responsibilities: ["Research local public-entity bid boards", "Record buyer, deadline and source link"],
    tools: ["claude.web_search", "claude.structured"],
    input: "{ region?: string }", output: "Opportunity[] (prospect_lead)",
    requires: ["ai", "profile"], defaultSchedule: "45 12 * * 2,5", defaultBudgetUsd: 25,
    verification: "Source URL required and must come from the search results.",
    tasks: [{ id: "scan", label: "Research local bid boards" }],
    avatar: { initials: "MS", hue: 280 },
  },
  {
    id: "corporate-scout", number: "06", name: "Corporate Scout", division: "corporate",
    role: "Find public corporate RFPs and supplier programs",
    responsibilities: ["Find official supplier registration programs (Walmart, Amazon, Apple, Boeing, Costco, FedEx, …)", "Find publicly advertised corporate RFPs", "Separate verified RFPs from supplier programs and prospecting leads"],
    tools: ["claude.web_search", "claude.structured"],
    input: "{ companies?: string[] }", output: "Opportunity[] (supplier_registration | prospect_lead)",
    requires: ["ai", "profile"], defaultSchedule: "0 13 * * 3", defaultBudgetUsd: 25,
    verification: "A supplier portal is never labelled an open contract.",
    tasks: [{ id: "scan", label: "Research supplier programs" }],
    avatar: { initials: "CS", hue: 30 },
  },
  {
    id: "subcontract-intel", number: "07", name: "Subcontract Intelligence", division: "government",
    role: "Identify primes and teaming targets",
    responsibilities: ["Rank prime contractors winning in your NAICS codes", "Produce teaming/subcontracting targets with public award evidence"],
    tools: ["usaspending.gov"],
    input: "{ naics?: string[] }", output: "Finding(kind=subcontract)[]",
    requires: ["usaspending", "profile"], defaultSchedule: "0 14 * * 1", defaultBudgetUsd: 0,
    verification: "Each prime links to its USAspending award records.",
    tasks: [{ id: "primes", label: "Find prime contractors" }],
    avatar: { initials: "SI", hue: 330 },
  },
  {
    id: "award-intel", number: "08", name: "Award Intelligence", division: "government",
    role: "Historical award research",
    responsibilities: ["Pull historical contract awards", "Identify incumbents, durations and values", "Flag potential renewal windows as predictions"],
    tools: ["usaspending.gov"],
    input: "{ naics?: string[], years?: number }", output: "AwardRecord[] + predicted Opportunity[]",
    requires: ["usaspending", "profile"], defaultSchedule: "30 10 * * 1", defaultBudgetUsd: 0,
    verification: "Renewal windows are stored with verificationClass=predicted.",
    tasks: [{ id: "awards", label: "Refresh award history" }],
    avatar: { initials: "AI", hue: 50 },
  },
  {
    id: "document-intel", number: "09", name: "Document Intelligence", division: "government",
    role: "Read public RFPs/RFQs/SOWs and extract requirements with citations",
    responsibilities: ["Extract mandatory vs optional requirements", "Cite exact sections and quotes", "Verify each quote exists in the source text"],
    tools: ["sam.gov description API", "claude.structured", "document store"],
    input: "{ opportunityId }", output: "Requirement[] with Citation",
    requires: ["ai"], defaultBudgetUsd: 40,
    verification: "Quotes not found verbatim in the document are flagged as unverified citations.",
    tasks: [{ id: "extract", label: "Extract requirements", needsOpportunity: true }],
    avatar: { initials: "DI", hue: 190 },
  },
  {
    id: "financial-analyst", number: "10", name: "Financial Analyst", division: "financial",
    role: "Contract financial modelling",
    responsibilities: ["Revenue, cost, profit, cash flow and peak working capital", "Conservative / base / optimistic scenarios", "Capital efficiency ranking"],
    tools: ["financial engine (deterministic)"],
    input: "{ opportunityId? }", output: "FinancialModel",
    requires: [], defaultSchedule: "20 11 * * *", defaultBudgetUsd: 0,
    verification: "Flags every estimate not backed by a verified supplier quotation.",
    tasks: [{ id: "model-all", label: "Model all open opportunities" }],
    avatar: { initials: "FA", hue: 145 },
  },
  {
    id: "eligibility-analyst", number: "11", name: "Eligibility Analyst", division: "financial",
    role: "Qualification check against requirements",
    responsibilities: ["SAM/UEI/CAGE, NAICS, size, set-aside, certifications, insurance, bonding, security, domestic sourcing", "Never mark an unverified qualification as satisfied"],
    tools: ["company profile", "requirement store"],
    input: "{ opportunityId }", output: "Requirement.compliance updates",
    requires: ["profile"], defaultBudgetUsd: 0,
    verification: "Compliance is set to verified only when the matching profile credential is verified.",
    tasks: [{ id: "check", label: "Run eligibility check", needsOpportunity: true }],
    avatar: { initials: "EA", hue: 100 },
  },
  {
    id: "supplier-intel", number: "12", name: "Supplier Intelligence", division: "supplier",
    role: "Find legitimate fulfillment partners",
    responsibilities: ["Match supplier database to requirements", "Research manufacturers/distributors with public contact routes", "Identify how to request a quote"],
    tools: ["supplier db", "claude.web_search", "claude.structured"],
    input: "{ opportunityId }", output: "Supplier[] (unverified until contacted)",
    requires: ["ai"], defaultBudgetUsd: 25,
    verification: "New suppliers enter as unverified with their source URL.",
    tasks: [{ id: "discover", label: "Discover suppliers", needsOpportunity: true }],
    avatar: { initials: "SU", hue: 20 },
  },
  {
    id: "competitive-intel", number: "13", name: "Competitive Intelligence", division: "government",
    role: "Public competitor analysis",
    responsibilities: ["Award concentration by recipient", "Apparent competition level per opportunity"],
    tools: ["usaspending.gov"],
    input: "{ opportunityId }", output: "ScoringSignals.competition update + Finding",
    requires: ["usaspending"], defaultBudgetUsd: 0,
    verification: "Uses public award data only; no non-public pricing.",
    tasks: [{ id: "assess", label: "Assess competition", needsOpportunity: true }],
    avatar: { initials: "CI", hue: 0 },
  },
  {
    id: "proposal-architect", number: "14", name: "Proposal Architect", division: "proposal",
    role: "Draft proposals and compliance matrices",
    responsibilities: ["Outlines, technical drafts, executive summaries, capability statements, pricing schedules, compliance matrices, staffing & schedules", "Flag unsupported claims"],
    tools: ["claude.structured", "company profile", "requirement store"],
    input: "{ opportunityId, kind }", output: "ProposalDoc version (requires human review)",
    requires: ["ai", "profile"], defaultBudgetUsd: 60,
    verification: "Claims not supported by the profile are flagged; nothing is submitted.",
    tasks: [{ id: "draft", label: "Draft proposal", needsOpportunity: true }],
    avatar: { initials: "PA", hue: 240 },
  },
  {
    id: "business-dev", number: "15", name: "Business Development", division: "supplier",
    role: "Draft professional outreach",
    responsibilities: ["Clarification requests via official channels", "Supplier quote requests", "Teaming inquiries"],
    tools: ["claude.structured", "approval queue"],
    input: "{ opportunityId, purpose }", output: "Approval(kind=communication)",
    requires: ["ai", "profile"], defaultBudgetUsd: 15,
    verification: "Nothing is sent without founder approval.",
    tasks: [{ id: "draft-rfq", label: "Draft supplier quote request", needsOpportunity: true }, { id: "draft-clarification", label: "Draft clarification question", needsOpportunity: true }],
    avatar: { initials: "BD", hue: 300 },
  },
  {
    id: "risk-intel", number: "16", name: "Risk Intelligence", division: "financial",
    role: "Financial, delivery, contractual and regulatory risk",
    responsibilities: ["Liquidated damages, termination, payment delay, scope uncertainty", "Supplier and delivery risk"],
    tools: ["claude.structured", "financial engine"],
    input: "{ opportunityId }", output: "AiAnalysis.primaryRisks + Finding(kind=risk)",
    requires: ["ai"], defaultBudgetUsd: 30,
    verification: "Each risk must reference the requirement or document it came from, or be labelled general.",
    tasks: [{ id: "analyze", label: "Executive analysis & risks", needsOpportunity: true }],
    avatar: { initials: "RI", hue: 10 },
  },
  {
    id: "contract-ops", number: "17", name: "Contract Operations", division: "proposal",
    role: "Track awarded contracts",
    responsibilities: ["Deliverables and milestones", "Invoices, payments and receivables aging", "Supplier performance"],
    tools: ["contract store"],
    input: "{}", output: "Finding(kind=risk) for overdue items",
    requires: [], defaultSchedule: "0 12 * * *", defaultBudgetUsd: 0,
    verification: "Revenue is counted as collected only when a payment is recorded.",
    tasks: [{ id: "review", label: "Review contracts" }],
    avatar: { initials: "CO", hue: 170 },
  },
  {
    id: "market-forecast", number: "18", name: "Market Forecasting", division: "financial",
    role: "Spending trends and demand forecasts",
    responsibilities: ["Spending by agency, NAICS and fiscal year", "Identify likely future demand (labelled predictions)"],
    tools: ["usaspending.gov"],
    input: "{ naics?: string[] }", output: "Finding(kind=market, isPrediction=true)",
    requires: ["usaspending", "profile"], defaultSchedule: "0 15 1 * *", defaultBudgetUsd: 0,
    verification: "Forecasts are never shown as contracts.",
    tasks: [{ id: "trends", label: "Refresh market trends" }],
    avatar: { initials: "MF", hue: 75 },
  },
];

export const agentById = (id: string) => AGENTS.find((a) => a.id === id);

export const DIVISIONS: Record<Division, string> = {
  command: "Executive command room",
  government: "Government intelligence division",
  corporate: "Corporate intelligence division",
  financial: "Financial analysis division",
  supplier: "Supplier networking division",
  proposal: "Proposal preparation division",
};
