-- Studio schema (Supabase / Postgres 15+).
-- Document model: every table is (id, created_at, updated_at, data jsonb). The application
-- reads and writes `data`; generated columns below expose the fields used for filtering,
-- indexing and SQL reporting. All tables use the `studio_` prefix so the studio can share a
-- project with other apps.
--
-- Security: RLS is enabled with NO policies, so the anon and authenticated keys can read or
-- write nothing. Only the server, using the service-role key, has access.

begin;
create table if not exists public.studio_settings (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null
);
alter table public.studio_settings enable row level security;
revoke all on public.studio_settings from anon, authenticated;
create index if not exists studio_settings_created_idx on public.studio_settings (created_at desc);

create table if not exists public.studio_packages (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  price_usd numeric generated always as ((data->>'price_usd')::numeric) stored,
  active boolean generated always as ((data->>'active')::boolean) stored
);
alter table public.studio_packages enable row level security;
revoke all on public.studio_packages from anon, authenticated;
create index if not exists studio_packages_created_idx on public.studio_packages (created_at desc);

create table if not exists public.studio_upgrades (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  price_usd numeric generated always as ((data->>'price_usd')::numeric) stored,
  active boolean generated always as ((data->>'active')::boolean) stored
);
alter table public.studio_upgrades enable row level security;
revoke all on public.studio_upgrades from anon, authenticated;
create index if not exists studio_upgrades_created_idx on public.studio_upgrades (created_at desc);

create table if not exists public.studio_prospects (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  business_name text generated always as (data->>'business_name') stored,
  industry text generated always as (data->>'industry') stored,
  stage text generated always as (data->>'stage') stored,
  score numeric generated always as ((data->>'score')::numeric) stored,
  qualified boolean generated always as ((data->>'qualified')::boolean) stored,
  email text generated always as (data->>'email') stored,
  dedupe_key text generated always as (data->>'dedupe_key') stored
);
alter table public.studio_prospects enable row level security;
revoke all on public.studio_prospects from anon, authenticated;
create index if not exists studio_prospects_business_name_idx on public.studio_prospects (business_name);
create index if not exists studio_prospects_industry_idx on public.studio_prospects (industry);
create index if not exists studio_prospects_stage_idx on public.studio_prospects (stage);
create index if not exists studio_prospects_score_idx on public.studio_prospects (score);
create index if not exists studio_prospects_qualified_idx on public.studio_prospects (qualified);
create index if not exists studio_prospects_email_idx on public.studio_prospects (email);
create index if not exists studio_prospects_dedupe_key_idx on public.studio_prospects (dedupe_key);
create index if not exists studio_prospects_created_idx on public.studio_prospects (created_at desc);

create table if not exists public.studio_concepts (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  prospect_id text generated always as (data->>'prospect_id') stored
);
alter table public.studio_concepts enable row level security;
revoke all on public.studio_concepts from anon, authenticated;
create index if not exists studio_concepts_prospect_id_idx on public.studio_concepts (prospect_id);
create index if not exists studio_concepts_created_idx on public.studio_concepts (created_at desc);

create table if not exists public.studio_outreach (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  prospect_id text generated always as (data->>'prospect_id') stored,
  status text generated always as (data->>'status') stored,
  sent_at text generated always as (data->>'sent_at') stored,
  preview_token_hash text generated always as (data->>'preview_token_hash') stored
);
alter table public.studio_outreach enable row level security;
revoke all on public.studio_outreach from anon, authenticated;
create index if not exists studio_outreach_prospect_id_idx on public.studio_outreach (prospect_id);
create index if not exists studio_outreach_status_idx on public.studio_outreach (status);
create index if not exists studio_outreach_sent_at_idx on public.studio_outreach (sent_at);
create index if not exists studio_outreach_preview_token_hash_idx on public.studio_outreach (preview_token_hash);
create index if not exists studio_outreach_created_idx on public.studio_outreach (created_at desc);

create table if not exists public.studio_suppression (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  value text generated always as (data->>'value') stored
);
alter table public.studio_suppression enable row level security;
revoke all on public.studio_suppression from anon, authenticated;
create index if not exists studio_suppression_value_idx on public.studio_suppression (value);
create index if not exists studio_suppression_created_idx on public.studio_suppression (created_at desc);

create table if not exists public.studio_inquiries (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  status text generated always as (data->>'status') stored,
  prospect_id text generated always as (data->>'prospect_id') stored
);
alter table public.studio_inquiries enable row level security;
revoke all on public.studio_inquiries from anon, authenticated;
create index if not exists studio_inquiries_status_idx on public.studio_inquiries (status);
create index if not exists studio_inquiries_prospect_id_idx on public.studio_inquiries (prospect_id);
create index if not exists studio_inquiries_created_idx on public.studio_inquiries (created_at desc);

create table if not exists public.studio_proposals (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  prospect_id text generated always as (data->>'prospect_id') stored,
  status text generated always as (data->>'status') stored,
  token_hash text generated always as (data->>'token_hash') stored,
  total_usd numeric generated always as ((data->>'total_usd')::numeric) stored
);
alter table public.studio_proposals enable row level security;
revoke all on public.studio_proposals from anon, authenticated;
create index if not exists studio_proposals_prospect_id_idx on public.studio_proposals (prospect_id);
create index if not exists studio_proposals_status_idx on public.studio_proposals (status);
create index if not exists studio_proposals_token_hash_idx on public.studio_proposals (token_hash);
create index if not exists studio_proposals_created_idx on public.studio_proposals (created_at desc);

create table if not exists public.studio_orders (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  woo_order_id text generated always as (data->>'woo_order_id') stored,
  status text generated always as (data->>'status') stored,
  customer_email text generated always as (data->>'customer_email') stored,
  total_usd numeric generated always as ((data->>'total_usd')::numeric) stored
);
alter table public.studio_orders enable row level security;
revoke all on public.studio_orders from anon, authenticated;
create index if not exists studio_orders_woo_order_id_idx on public.studio_orders (woo_order_id);
create index if not exists studio_orders_status_idx on public.studio_orders (status);
create index if not exists studio_orders_customer_email_idx on public.studio_orders (customer_email);
create index if not exists studio_orders_created_idx on public.studio_orders (created_at desc);

create table if not exists public.studio_projects (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  order_id text generated always as (data->>'order_id') stored,
  stage text generated always as (data->>'stage') stored,
  package_id text generated always as (data->>'package_id') stored,
  customer_email text generated always as (data->>'customer_email') stored,
  portal_token_hash text generated always as (data->>'portal_token_hash') stored
);
alter table public.studio_projects enable row level security;
revoke all on public.studio_projects from anon, authenticated;
create index if not exists studio_projects_order_id_idx on public.studio_projects (order_id);
create index if not exists studio_projects_stage_idx on public.studio_projects (stage);
create index if not exists studio_projects_package_id_idx on public.studio_projects (package_id);
create index if not exists studio_projects_customer_email_idx on public.studio_projects (customer_email);
create index if not exists studio_projects_portal_token_hash_idx on public.studio_projects (portal_token_hash);
create index if not exists studio_projects_created_idx on public.studio_projects (created_at desc);

create table if not exists public.studio_documents (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  project_id text generated always as (data->>'project_id') stored,
  kind text generated always as (data->>'kind') stored,
  status text generated always as (data->>'status') stored
);
alter table public.studio_documents enable row level security;
revoke all on public.studio_documents from anon, authenticated;
create index if not exists studio_documents_project_id_idx on public.studio_documents (project_id);
create index if not exists studio_documents_kind_idx on public.studio_documents (kind);
create index if not exists studio_documents_status_idx on public.studio_documents (status);
create index if not exists studio_documents_created_idx on public.studio_documents (created_at desc);

create table if not exists public.studio_assets (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  project_id text generated always as (data->>'project_id') stored,
  kind text generated always as (data->>'kind') stored
);
alter table public.studio_assets enable row level security;
revoke all on public.studio_assets from anon, authenticated;
create index if not exists studio_assets_project_id_idx on public.studio_assets (project_id);
create index if not exists studio_assets_kind_idx on public.studio_assets (kind);
create index if not exists studio_assets_created_idx on public.studio_assets (created_at desc);

create table if not exists public.studio_renders (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  project_id text generated always as (data->>'project_id') stored,
  status text generated always as (data->>'status') stored,
  concept_id text generated always as (data->>'concept_id') stored
);
alter table public.studio_renders enable row level security;
revoke all on public.studio_renders from anon, authenticated;
create index if not exists studio_renders_project_id_idx on public.studio_renders (project_id);
create index if not exists studio_renders_status_idx on public.studio_renders (status);
create index if not exists studio_renders_concept_id_idx on public.studio_renders (concept_id);
create index if not exists studio_renders_created_idx on public.studio_renders (created_at desc);

create table if not exists public.studio_revisions (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  project_id text generated always as (data->>'project_id') stored,
  status text generated always as (data->>'status') stored
);
alter table public.studio_revisions enable row level security;
revoke all on public.studio_revisions from anon, authenticated;
create index if not exists studio_revisions_project_id_idx on public.studio_revisions (project_id);
create index if not exists studio_revisions_status_idx on public.studio_revisions (status);
create index if not exists studio_revisions_created_idx on public.studio_revisions (created_at desc);

create table if not exists public.studio_approvals (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  kind text generated always as (data->>'kind') stored,
  status text generated always as (data->>'status') stored,
  entity_id text generated always as (data->>'entity_id') stored,
  amount_usd numeric generated always as ((data->>'amount_usd')::numeric) stored
);
alter table public.studio_approvals enable row level security;
revoke all on public.studio_approvals from anon, authenticated;
create index if not exists studio_approvals_kind_idx on public.studio_approvals (kind);
create index if not exists studio_approvals_status_idx on public.studio_approvals (status);
create index if not exists studio_approvals_entity_id_idx on public.studio_approvals (entity_id);
create index if not exists studio_approvals_created_idx on public.studio_approvals (created_at desc);

create table if not exists public.studio_agent_runs (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  agent text generated always as (data->>'agent') stored,
  status text generated always as (data->>'status') stored,
  cost_usd numeric generated always as ((data->>'cost_usd')::numeric) stored
);
alter table public.studio_agent_runs enable row level security;
revoke all on public.studio_agent_runs from anon, authenticated;
create index if not exists studio_agent_runs_agent_idx on public.studio_agent_runs (agent);
create index if not exists studio_agent_runs_status_idx on public.studio_agent_runs (status);
create index if not exists studio_agent_runs_created_idx on public.studio_agent_runs (created_at desc);

create table if not exists public.studio_ledger (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  kind text generated always as (data->>'kind') stored,
  amount_usd numeric generated always as ((data->>'amount_usd')::numeric) stored,
  project_id text generated always as (data->>'project_id') stored,
  order_id text generated always as (data->>'order_id') stored,
  external_ref text generated always as (data->>'external_ref') stored,
  occurred_at text generated always as (data->>'occurred_at') stored
);
alter table public.studio_ledger enable row level security;
revoke all on public.studio_ledger from anon, authenticated;
create index if not exists studio_ledger_kind_idx on public.studio_ledger (kind);
create index if not exists studio_ledger_project_id_idx on public.studio_ledger (project_id);
create index if not exists studio_ledger_order_id_idx on public.studio_ledger (order_id);
create index if not exists studio_ledger_external_ref_idx on public.studio_ledger (external_ref);
create index if not exists studio_ledger_occurred_at_idx on public.studio_ledger (occurred_at);
create index if not exists studio_ledger_created_idx on public.studio_ledger (created_at desc);

create table if not exists public.studio_audit (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  data jsonb not null,
  actor text generated always as (data->>'actor') stored,
  action text generated always as (data->>'action') stored
);
alter table public.studio_audit enable row level security;
revoke all on public.studio_audit from anon, authenticated;
create index if not exists studio_audit_actor_idx on public.studio_audit (actor);
create index if not exists studio_audit_action_idx on public.studio_audit (action);
create index if not exists studio_audit_created_idx on public.studio_audit (created_at desc);

-- Each external payment/fee/refund is recorded once (webhooks are retried).
create unique index if not exists studio_ledger_external_ref_uq
  on public.studio_ledger (kind, external_ref) where external_ref is not null and external_ref <> '';
create unique index if not exists studio_orders_woo_uq on public.studio_orders (woo_order_id);

-- Atomic JSON merge used by the app for every update.
create or replace function public.studio_patch(t text, rid text, patch jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  result jsonb;
begin
  if t !~ '^studio_[a-z_]+$' then
    raise exception 'invalid table %', t;
  end if;
  execute format('update public.%I set data = data || $1, updated_at = now() where id = $2 returning data', t)
    into result using patch, rid;
  return result;
end;
$$;
revoke all on function public.studio_patch(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.studio_patch(text, text, jsonb) to service_role;

-- Private bucket for customer uploads, renders and deliverables (signed URLs only).
insert into storage.buckets (id, name, public)
values ('studio-assets', 'studio-assets', false)
on conflict (id) do nothing;

-- Reporting views (service role / SQL editor only).
create or replace view public.studio_monthly_pnl with (security_invoker = true) as
select date_trunc('month', (occurred_at)::timestamptz) as month,
       sum(case when kind = 'revenue' then amount_usd else 0 end) as revenue,
       sum(case when kind = 'refund' then amount_usd else 0 end) as refunds,
       sum(case when kind = 'payment_fee' then amount_usd else 0 end) as fees,
       sum(case when kind like 'cost\_%' then amount_usd else 0 end) as costs,
       sum(case when kind = 'revenue' then amount_usd when kind in ('refund','payment_fee') or kind like 'cost\_%' then -amount_usd else 0 end) as gross_profit
from public.studio_ledger group by 1 order by 1 desc;
revoke all on public.studio_monthly_pnl from anon, authenticated;

create or replace view public.studio_pipeline_counts with (security_invoker = true) as
select stage, count(*) as prospects, round(avg(score)) as avg_score
from public.studio_prospects group by stage;
revoke all on public.studio_pipeline_counts from anon, authenticated;

commit;
