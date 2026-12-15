-- Studio Command Center — initial schema.
-- Hybrid relational design: every table has a text primary key, promoted columns for keys / filters /
-- indexes, and the full record in `data jsonb` (the TypeScript types in src/lib/types.ts are the
-- document schema). Generated from src/lib/db/tables.ts — keep them in sync.
--
-- Security: Row Level Security is enabled on every table with NO policies for anon/authenticated
-- roles, so the public anon key cannot read or write anything. The server uses the service-role key
-- (which bypasses RLS) only from server-side code. Never expose the service-role key to the browser.

create extension if not exists pgcrypto;

-- Companies (leads)
create table if not exists public.companies (
  id text primary key,
  domain text not null unique,
  industry text,
  stage text,
  score integer,
  country text,
  demo boolean,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists companies_industry_idx on public.companies (industry);
create index if not exists companies_stage_idx on public.companies (stage);
create index if not exists companies_score_idx on public.companies (score);
create index if not exists companies_country_idx on public.companies (country);
create index if not exists companies_demo_idx on public.companies (demo);
alter table public.companies enable row level security;

-- Contacts
create table if not exists public.contacts (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  email text,
  verification text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists contacts_company_id_idx on public.contacts (company_id);
create index if not exists contacts_email_idx on public.contacts (email);
create index if not exists contacts_verification_idx on public.contacts (verification);
alter table public.contacts enable row level security;

-- Industries
create table if not exists public.industries (
  id text primary key,
  name text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists industries_name_idx on public.industries (name);
alter table public.industries enable row level security;

-- Funding events
create table if not exists public.funding_events (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  kind text,
  amount_usd numeric,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists funding_events_company_id_idx on public.funding_events (company_id);
create index if not exists funding_events_kind_idx on public.funding_events (kind);
create index if not exists funding_events_amount_usd_idx on public.funding_events (amount_usd);
alter table public.funding_events enable row level security;

-- Buying signals
create table if not exists public.buying_signals (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  classification text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists buying_signals_company_id_idx on public.buying_signals (company_id);
create index if not exists buying_signals_classification_idx on public.buying_signals (classification);
alter table public.buying_signals enable row level security;

-- Website audits
create table if not exists public.website_audits (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists website_audits_company_id_idx on public.website_audits (company_id);
alter table public.website_audits enable row level security;

-- Social media audits
create table if not exists public.social_media_audits (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  platform text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists social_media_audits_company_id_idx on public.social_media_audits (company_id);
create index if not exists social_media_audits_platform_idx on public.social_media_audits (platform);
alter table public.social_media_audits enable row level security;

-- Competitor reports
create table if not exists public.competitor_reports (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists competitor_reports_company_id_idx on public.competitor_reports (company_id);
alter table public.competitor_reports enable row level security;

-- Research sources
create table if not exists public.research_sources (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  url text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists research_sources_company_id_idx on public.research_sources (company_id);
create index if not exists research_sources_url_idx on public.research_sources (url);
alter table public.research_sources enable row level security;

-- Lead scores
create table if not exists public.lead_scores (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  total integer,
  tier text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lead_scores_company_id_idx on public.lead_scores (company_id);
create index if not exists lead_scores_total_idx on public.lead_scores (total);
create index if not exists lead_scores_tier_idx on public.lead_scores (tier);
alter table public.lead_scores enable row level security;

-- Creative concepts
create table if not exists public.creative_concepts (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists creative_concepts_company_id_idx on public.creative_concepts (company_id);
alter table public.creative_concepts enable row level security;

-- Portfolio projects
create table if not exists public.portfolio_projects (
  id text primary key,
  category text,
  kind text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists portfolio_projects_category_idx on public.portfolio_projects (category);
create index if not exists portfolio_projects_kind_idx on public.portfolio_projects (kind);
alter table public.portfolio_projects enable row level security;

-- Proposals
create table if not exists public.proposals (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  status text,
  price_usd numeric,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists proposals_company_id_idx on public.proposals (company_id);
create index if not exists proposals_status_idx on public.proposals (status);
create index if not exists proposals_price_usd_idx on public.proposals (price_usd);
alter table public.proposals enable row level security;

-- Outreach messages
create table if not exists public.outreach_messages (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  status text,
  channel text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists outreach_messages_company_id_idx on public.outreach_messages (company_id);
create index if not exists outreach_messages_status_idx on public.outreach_messages (status);
create index if not exists outreach_messages_channel_idx on public.outreach_messages (channel);
alter table public.outreach_messages enable row level security;

-- Communication history
create table if not exists public.communication_history (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  direction text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists communication_history_company_id_idx on public.communication_history (company_id);
create index if not exists communication_history_direction_idx on public.communication_history (direction);
alter table public.communication_history enable row level security;

-- Follow-ups
create table if not exists public.follow_ups (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  status text,
  due_at timestamptz,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists follow_ups_company_id_idx on public.follow_ups (company_id);
create index if not exists follow_ups_status_idx on public.follow_ups (status);
create index if not exists follow_ups_due_at_idx on public.follow_ups (due_at);
alter table public.follow_ups enable row level security;

-- Sales pipeline
create table if not exists public.sales_pipeline (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  stage text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sales_pipeline_company_id_idx on public.sales_pipeline (company_id);
create index if not exists sales_pipeline_stage_idx on public.sales_pipeline (stage);
alter table public.sales_pipeline enable row level security;

-- Contracts
create table if not exists public.contracts (
  id text primary key,
  company_id text references public.companies(id) on delete cascade,
  value_usd numeric,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists contracts_company_id_idx on public.contracts (company_id);
create index if not exists contracts_value_usd_idx on public.contracts (value_usd);
alter table public.contracts enable row level security;

-- Payments
create table if not exists public.payments (
  id text primary key,
  contract_id text references public.contracts(id) on delete cascade,
  company_id text references public.companies(id) on delete cascade,
  amount_usd numeric,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_contract_id_idx on public.payments (contract_id);
create index if not exists payments_company_id_idx on public.payments (company_id);
create index if not exists payments_amount_usd_idx on public.payments (amount_usd);
alter table public.payments enable row level security;

-- Production projects
create table if not exists public.production_projects (
  id text primary key,
  contract_id text references public.contracts(id) on delete cascade,
  company_id text references public.companies(id) on delete cascade,
  status text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists production_projects_contract_id_idx on public.production_projects (contract_id);
create index if not exists production_projects_company_id_idx on public.production_projects (company_id);
create index if not exists production_projects_status_idx on public.production_projects (status);
alter table public.production_projects enable row level security;

-- Agent tasks (queue)
create table if not exists public.agent_tasks (
  id text primary key,
  agent_id text,
  status text,
  run_after timestamptz,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_tasks_agent_id_idx on public.agent_tasks (agent_id);
create index if not exists agent_tasks_status_idx on public.agent_tasks (status);
create index if not exists agent_tasks_run_after_idx on public.agent_tasks (run_after);
alter table public.agent_tasks enable row level security;

-- Agent runs
create table if not exists public.agent_runs (
  id text primary key,
  agent_id text,
  status text,
  started_at timestamptz,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_runs_agent_id_idx on public.agent_runs (agent_id);
create index if not exists agent_runs_status_idx on public.agent_runs (status);
create index if not exists agent_runs_started_at_idx on public.agent_runs (started_at);
alter table public.agent_runs enable row level security;

-- Agent errors
create table if not exists public.agent_errors (
  id text primary key,
  agent_id text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_errors_agent_id_idx on public.agent_errors (agent_id);
alter table public.agent_errors enable row level security;

-- API usage
create table if not exists public.api_usage (
  id text primary key,
  provider text,
  agent_id text,
  at timestamptz,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists api_usage_provider_idx on public.api_usage (provider);
create index if not exists api_usage_agent_id_idx on public.api_usage (agent_id);
create index if not exists api_usage_at_idx on public.api_usage (at);
alter table public.api_usage enable row level security;

-- Operating expenses
create table if not exists public.operating_expenses (
  id text primary key,
  category text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists operating_expenses_category_idx on public.operating_expenses (category);
alter table public.operating_expenses enable row level security;

-- Suppression list
create table if not exists public.suppression_list (
  id text primary key,
  kind text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists suppression_list_kind_idx on public.suppression_list (kind);
alter table public.suppression_list enable row level security;

-- System settings
create table if not exists public.system_settings (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.system_settings enable row level security;

-- Agent configuration
create table if not exists public.agent_configs (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.agent_configs enable row level security;

-- Search campaigns
create table if not exists public.campaigns (
  id text primary key,
  status text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists campaigns_status_idx on public.campaigns (status);
alter table public.campaigns enable row level security;

-- Search cache
create table if not exists public.search_cache (
  id text primary key,
  provider text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists search_cache_provider_idx on public.search_cache (provider);
alter table public.search_cache enable row level security;

-- Activity log
create table if not exists public.activity_log (
  id text primary key,
  kind text,
  at timestamptz,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists activity_log_kind_idx on public.activity_log (kind);
create index if not exists activity_log_at_idx on public.activity_log (at);
alter table public.activity_log enable row level security;

-- Executive reports
create table if not exists public.reports (
  id text primary key,
  date text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reports_date_idx on public.reports (date);
alter table public.reports enable row level security;

-- Fast lookups on document fields used by `where()` (data->>'field').
create index if not exists companies_score_desc_idx on public.companies (score desc nulls last);
create index if not exists outreach_pending_idx on public.outreach_messages (status) where status in ('draft','approved','blocked');
create index if not exists tasks_pending_idx on public.agent_tasks (run_after) where status = 'pending';
create index if not exists api_usage_month_idx on public.api_usage (at desc);

-- Portfolio media bucket (public read so thumbnails/videos render in proposals; writes only via service role).
insert into storage.buckets (id, name, public) values ('portfolio', 'portfolio', true) on conflict (id) do nothing;
