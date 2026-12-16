// The 18 specialised agents. This file is the single source of truth for each agent's role,
// authorised tools, I/O contract, default schedule, budget and source-verification rule.
// Execution lives in ./handlers.ts; the runner (./runner.ts) records every run.

export type Requirement = "ai" | "sam" | "usaspending" | "web" | "profile";
export type Division = "command" | "government" | "corporate" | "financial" | "supplier" | "proposal" | "funding";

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

  // ---------------------------------------------------------------- Bathtub CEOs funding agents
  {
    id: "capital-scout", number: "F1", name: "Capital Scout", division: "funding",
    role: "Find active funding opportunities for Bathtub CEOs",
    responsibilities: ["Angels, entertainment & AI investors, family offices, strategics, financiers", "Production contracts, sponsorships, licensing, accelerators and grants", "Prioritise decision-makers who can commit quickly"],
    tools: ["claude.web_search", "claude.structured", "funding_leads", "funding_sources"],
    input: "{ category?, query? }", output: "FundingLead[] (status=new) → Lead Intelligence",
    requires: ["ai"], defaultSchedule: "0 */3 * * *", defaultBudgetUsd: 80,
    verification: "A lead is stored only if its source URL was returned by the search tool; duplicates are rejected by normalized domain/name.",
    tasks: [{ id: "scan", label: "Scout for funding opportunities" }],
    avatar: { initials: "CS", hue: 200 },
  },
  {
    id: "lead-intel", number: "F2", name: "Lead Intelligence", division: "funding",
    role: "Research each funding lead",
    responsibilities: ["Decision-maker and published contact channels", "Thesis, check size, portfolio, recent deals", "Requirements, timeline, warm-intro paths, sources, missing data"],
    tools: ["claude.web_search", "claude.structured", "investor_contacts"],
    input: "{ leadId }", output: "FundingLead (researched) + InvestorContact[] → Qualification",
    requires: ["ai"], defaultBudgetUsd: 100,
    verification: "Contacts are kept only when the exact value was on a retrieved page; they stay unverified until the founder confirms.",
    tasks: [{ id: "research", label: "Research lead" }],
    avatar: { initials: "LI", hue: 190 },
  },
  {
    id: "funding-qualifier", number: "F3", name: "Capital Qualification", division: "funding",
    role: "Score leads 0–100 and rank by closing speed",
    responsibilities: ["Alignment 25 · speed 30 · access 15 · amount 15 · activity 10 · strategic 5", "Priority tiers and funding priority rules", "Sort by tier, closing speed and contact accessibility"],
    tools: ["funding engine (deterministic)"],
    input: "{ leadId? }", output: "Qualification → Outreach",
    requires: [], defaultBudgetUsd: 0,
    verification: "Scores are a heuristic ranking, never shown as a probability.",
    tasks: [{ id: "score", label: "Score leads" }],
    avatar: { initials: "CQ", hue: 145 },
  },
  {
    id: "funding-outreach", number: "F4", name: "Investor Outreach", division: "funding",
    role: "Draft personalized outreach for founder approval",
    responsibilities: ["Email under 150 words + LinkedIn message", "Investor-specific relevance, one call to action", "Compliance screen before approval"],
    tools: ["claude.structured", "funding_communications"],
    input: "{ leadId }", output: "Communication drafts (require founder approval)",
    requires: ["ai"], defaultBudgetUsd: 60,
    verification: "Nothing is sent without founder approval; claims are limited to verified company facts.",
    tasks: [{ id: "draft", label: "Draft outreach" }],
    avatar: { initials: "IO", hue: 260 },
  },
  {
    id: "funding-followup", number: "F5", name: "Follow-Up", division: "funding",
    role: "Monitor replies and keep conversations moving",
    responsibilities: ["Read Gmail replies to our threads", "Classify responses and update leads/deals", "Draft follow-ups after set intervals; stop on decline or opt-out"],
    tools: ["gmail api", "claude.structured"],
    input: "{}", output: "Communication(inbound) + classification + follow-up drafts",
    requires: [], defaultSchedule: "*/30 * * * *", defaultBudgetUsd: 30,
    verification: "Stages move only from real messages; positive replies float to the top of the pipeline.",
    tasks: [{ id: "monitor", label: "Check replies & follow-ups" }],
    avatar: { initials: "FU", hue: 300 },
  },
  {
    id: "deal-closer", number: "F6", name: "Deal Closer", division: "funding",
    role: "Convert interested parties into documented commitments",
    responsibilities: ["Amount, structure, decision-maker, deadlines", "Questions, documents, objections and next action", "Draft replies from verified facts"],
    tools: ["claude.structured", "closing_tasks"],
    input: "{ dealId }", output: "Deal plan + ClosingTask[] + reply draft",
    requires: ["ai"], defaultBudgetUsd: 60,
    verification: "Never negotiates binding terms, signs, or accepts capital; securities terms go to counsel.",
    tasks: [{ id: "prepare", label: "Prepare deal" }],
    avatar: { initials: "DC", hue: 30 },
  },
  {
    id: "funding-commander", number: "F7", name: "Funding Commander", division: "funding",
    role: "Coordinate all funding agents toward a first commitment by Dec 24",
    responsibilities: ["Assign research, scoring, drafting and deal prep", "Find stalled deals, deadlines and duplicate outreach", "Produce the founder's highest-priority closing actions"],
    tools: ["job queue", "all funding tables"],
    input: "{}", output: "CommanderBrief",
    requires: [], defaultSchedule: "5 * * * *", defaultBudgetUsd: 0,
    verification: "Prioritises live conversations over lead volume.",
    tasks: [{ id: "cycle", label: "Run command cycle" }],
    avatar: { initials: "FC", hue: 0 },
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
  funding: "Bathtub CEOs funding division",
};
