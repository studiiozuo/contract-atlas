// Table registry shared by both storage drivers and the Database Explorer.
// `columns` maps document fields to real Postgres columns (keys for relations, filters and indexes);
// the whole document is also stored in the `data` jsonb column.

export const TABLES = {
  // ---- required by the brief
  companies: { label: "Companies (leads)", columns: { domain: "domain", industry: "industry", stage: "stage", score: "score", country: "country", demo: "demo" } },
  contacts: { label: "Contacts", columns: { companyId: "company_id", email: "email", verification: "verification" } },
  industries: { label: "Industries", columns: { name: "name" } },
  funding_events: { label: "Funding events", columns: { companyId: "company_id", kind: "kind", amountUsd: "amount_usd" } },
  buying_signals: { label: "Buying signals", columns: { companyId: "company_id", classification: "classification" } },
  website_audits: { label: "Website audits", columns: { companyId: "company_id" } },
  social_media_audits: { label: "Social media audits", columns: { companyId: "company_id", platform: "platform" } },
  competitor_reports: { label: "Competitor reports", columns: { companyId: "company_id" } },
  research_sources: { label: "Research sources", columns: { companyId: "company_id", url: "url" } },
  lead_scores: { label: "Lead scores", columns: { companyId: "company_id", total: "total", tier: "tier" } },
  creative_concepts: { label: "Creative concepts", columns: { companyId: "company_id" } },
  portfolio_projects: { label: "Portfolio projects", columns: { category: "category", kind: "kind" } },
  proposals: { label: "Proposals", columns: { companyId: "company_id", status: "status", priceUsd: "price_usd" } },
  outreach_messages: { label: "Outreach messages", columns: { companyId: "company_id", status: "status", channel: "channel" } },
  communication_history: { label: "Communication history", columns: { companyId: "company_id", direction: "direction" } },
  follow_ups: { label: "Follow-ups", columns: { companyId: "company_id", status: "status", dueAt: "due_at" } },
  sales_pipeline: { label: "Sales pipeline", columns: { companyId: "company_id", stage: "stage" } },
  contracts: { label: "Contracts", columns: { companyId: "company_id", valueUsd: "value_usd" } },
  payments: { label: "Payments", columns: { contractId: "contract_id", companyId: "company_id", amountUsd: "amount_usd" } },
  production_projects: { label: "Production projects", columns: { contractId: "contract_id", companyId: "company_id", status: "status" } },
  agent_tasks: { label: "Agent tasks (queue)", columns: { agentId: "agent_id", status: "status", runAfter: "run_after" } },
  agent_runs: { label: "Agent runs", columns: { agentId: "agent_id", status: "status", startedAt: "started_at" } },
  agent_errors: { label: "Agent errors", columns: { agentId: "agent_id" } },
  api_usage: { label: "API usage", columns: { provider: "provider", agentId: "agent_id", at: "at" } },
  operating_expenses: { label: "Operating expenses", columns: { category: "category" } },
  suppression_list: { label: "Suppression list", columns: { kind: "kind" } },
  system_settings: { label: "System settings", columns: {} },
  // ---- supporting tables
  agent_configs: { label: "Agent configuration", columns: {} },
  campaigns: { label: "Search campaigns", columns: { status: "status" } },
  search_cache: { label: "Search cache", columns: { provider: "provider" } },
  activity_log: { label: "Activity log", columns: { kind: "kind", at: "at" } },
  reports: { label: "Executive reports", columns: { date: "date" } },
} as const satisfies Record<string, { label: string; columns: Record<string, string> }>;

export type Table = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as Table[];

/** Tables whose rows belong to a company (deleted with it — data deletion). */
export const COMPANY_CHILD_TABLES: Table[] = [
  "contacts", "funding_events", "buying_signals", "website_audits", "social_media_audits", "competitor_reports",
  "research_sources", "lead_scores", "creative_concepts", "proposals", "outreach_messages", "communication_history",
  "follow_ups", "sales_pipeline", "payments", "production_projects", "contracts",
];

export function rowColumns(table: Table, doc: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [field, col] of Object.entries(TABLES[table].columns as Record<string, string>)) {
    const v = doc[field];
    out[col] = v === undefined ? null : v;
  }
  return out;
}
