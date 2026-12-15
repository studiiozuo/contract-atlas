// The 15-agent workforce. Each agent has independent tasks, budget, run limits, logs and KPIs.
export type Requirement = "search" | "ai" | "youtube";

export interface AgentDef {
  id: string;
  number: number;
  name: string;
  role: string;
  tasks: { id: string; label: string; paid: boolean }[];
  /** Hard requirements. Agents with optional AI enhancement list it under `enhancedBy`. */
  requires: Requirement[];
  enhancedBy: Requirement[];
  kind: "research" | "processing";
  defaultSchedule?: string;
  defaultBudgetUsd: number;
  defaultDailyRuns: number;
  defaultBatch: number;
  kpi: string;
}

export const AGENTS: AgentDef[] = [
  { id: "cio", number: 1, name: "Chief Intelligence Officer", role: "Runs the daily workflow, assigns work, watches spend, prevents redundant research and writes the executive report.", tasks: [{ id: "daily_workflow", label: "Run daily workflow", paid: true }, { id: "executive_report", label: "Executive report", paid: false }], requires: [], enhancedBy: ["ai"], kind: "processing", defaultBudgetUsd: 5, defaultDailyRuns: 4, defaultBatch: 1, kpi: "Workflows completed" },
  { id: "discovery", number: 2, name: "Global Lead Discovery", role: "Finds companies on permitted public search results by industry, location and size.", tasks: [{ id: "discover", label: "Discover leads", paid: true }], requires: ["search"], enhancedBy: [], kind: "research", defaultBudgetUsd: 25, defaultDailyRuns: 10, defaultBatch: 100, kpi: "New companies" },
  { id: "funding", number: 3, name: "Funding Intelligence", role: "Finds funding rounds, offerings, launches and marketing-team growth with source URLs.", tasks: [{ id: "research", label: "Research funding", paid: true }], requires: ["search"], enhancedBy: ["ai"], kind: "research", defaultBudgetUsd: 15, defaultDailyRuns: 10, defaultBatch: 15, kpi: "Funding events" },
  { id: "website", number: 4, name: "Website Intelligence", role: "Reads each company's public website and writes an animation opportunity report.", tasks: [{ id: "audit", label: "Audit websites", paid: false }], requires: [], enhancedBy: ["ai"], kind: "research", defaultBudgetUsd: 15, defaultDailyRuns: 20, defaultBatch: 25, kpi: "Audits" },
  { id: "social", number: 5, name: "Social Media Intelligence", role: "Records public social profiles and, via official APIs, posting cadence and animation use.", tasks: [{ id: "audit", label: "Audit social media", paid: false }], requires: [], enhancedBy: ["youtube"], kind: "research", defaultBudgetUsd: 2, defaultDailyRuns: 10, defaultBatch: 25, kpi: "Profiles audited" },
  { id: "intent", number: 6, name: "Buying Intent", role: "Monitors public requests for animation/video work and separates confirmed from speculative demand.", tasks: [{ id: "scan", label: "Scan for buying signals", paid: true }], requires: ["search"], enhancedBy: ["ai"], kind: "research", defaultBudgetUsd: 10, defaultDailyRuns: 6, defaultBatch: 10, kpi: "Signals" },
  { id: "decision_makers", number: 7, name: "Decision-Maker Intelligence", role: "Identifies founders, CMOs and creative leads from company-published pages. Never guesses emails.", tasks: [{ id: "research", label: "Research decision-makers", paid: false }], requires: [], enhancedBy: ["ai"], kind: "research", defaultBudgetUsd: 10, defaultDailyRuns: 10, defaultBatch: 15, kpi: "Contacts" },
  { id: "competitor", number: 8, name: "Competitor Intelligence", role: "Profiles a prospect's competitors and how animation can differentiate the prospect.", tasks: [{ id: "analyze", label: "Analyze competitors", paid: true }], requires: ["ai"], enhancedBy: ["search"], kind: "research", defaultBudgetUsd: 5, defaultDailyRuns: 10, defaultBatch: 3, kpi: "Reports" },
  { id: "scoring", number: 9, name: "Lead Scoring", role: "Scores every prospect on the 100-point model with an evidence-backed breakdown.", tasks: [{ id: "score_all", label: "Score all leads", paid: false }], requires: [], enhancedBy: [], kind: "processing", defaultBudgetUsd: 0, defaultDailyRuns: 50, defaultBatch: 1000, kpi: "Leads scored" },
  { id: "creative", number: 10, name: "Creative Strategy", role: "Writes three tailored animation campaign concepts for each high-priority prospect.", tasks: [{ id: "generate", label: "Generate concepts", paid: true }], requires: [], enhancedBy: ["ai"], kind: "processing", defaultBudgetUsd: 8, defaultDailyRuns: 10, defaultBatch: 10, kpi: "Concepts" },
  { id: "portfolio", number: 11, name: "Portfolio Matching", role: "Matches the most relevant portfolio samples to every prospect.", tasks: [{ id: "match", label: "Match portfolio", paid: false }], requires: [], enhancedBy: [], kind: "processing", defaultBudgetUsd: 0, defaultDailyRuns: 20, defaultBatch: 200, kpi: "Matches" },
  { id: "proposal", number: 12, name: "Proposal Generation", role: "Builds priced proposals with cost and margin; every proposal waits for operator review.", tasks: [{ id: "generate", label: "Generate proposals", paid: true }], requires: [], enhancedBy: ["ai"], kind: "processing", defaultBudgetUsd: 5, defaultDailyRuns: 10, defaultBatch: 5, kpi: "Proposals" },
  { id: "outreach", number: 13, name: "Outreach Intelligence", role: "Drafts three outreach versions per prospect, runs compliance checks and queues them for approval.", tasks: [{ id: "draft", label: "Draft outreach", paid: true }], requires: [], enhancedBy: ["ai"], kind: "processing", defaultBudgetUsd: 5, defaultDailyRuns: 10, defaultBatch: 10, kpi: "Drafts" },
  { id: "crm", number: 14, name: "CRM & Follow-up", role: "Keeps the pipeline current, surfaces due follow-ups and stops outreach on reply, decline or unsubscribe.", tasks: [{ id: "maintain", label: "Maintain pipeline", paid: false }], requires: [], enhancedBy: [], kind: "processing", defaultBudgetUsd: 0, defaultDailyRuns: 24, defaultBatch: 500, kpi: "Actions" },
  { id: "revenue", number: 15, name: "Revenue & Performance", role: "Analyzes conversion, revenue, costs and agent ROI and recommends changes from real data.", tasks: [{ id: "analyze", label: "Analyze performance", paid: false }], requires: [], enhancedBy: [], kind: "processing", defaultBudgetUsd: 0, defaultDailyRuns: 10, defaultBatch: 1, kpi: "Reports" },
];

export const agentById = (id: string) => AGENTS.find((a) => a.id === id);
