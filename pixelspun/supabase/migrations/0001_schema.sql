-- PixelSpun Clipping Workforce — core schema.
-- Column names here are the contract for src/lib/db/schema.ts (checked by tests/db/schema-check).
-- Every tenant table carries org_id; isolation is enforced in the app (server) AND by RLS (0002).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
do $$ begin
  create type member_role as enum ('owner','admin','operator','viewer');
  create type agent_status as enum ('IDLE','RESEARCHING','ANALYZING','PROCESSING','RENDERING','REVIEWING','WAITING_FOR_APPROVAL','PUBLISHING','RECONCILING','BLOCKED','FAILED','COMPLETED');
  create type task_status as enum ('queued','waiting_dependencies','running','waiting_approval','blocked','succeeded','failed','cancelled','dead_letter');
  create type campaign_status as enum ('DISCOVERED','UNDER_REVIEW','APPROVED','ACTIVE','PAUSED','BUDGET_EXHAUSTED','EXPIRED','REJECTED');
  create type campaign_category as enum ('music','podcast','gaming','entertainment','finance','business','sports','lifestyle','education','other');
  create type source_permission as enum ('explicit','implicit','none','unknown');
  create type rights_basis as enum ('campaign_provided','own_content','licensed','public_domain');
  create type clip_stage as enum ('source_imported','transcribing','candidates','editing','rendering','quality_review','awaiting_approval','ready_to_publish','published','submitted','approved','paid','rejected');
  create type approval_status as enum ('pending','approved','rejected','revision_requested','expired');
  create type platform as enum ('tiktok','instagram','youtube','other');
  create type submission_status as enum ('draft','submitted','approved','rejected','paid');
  create type reward_kind as enum ('estimated','submitted','approved','rejected','adjustment');
  create type expense_category as enum ('api','rendering','storage','transcription','generation','subscription','other');
  create type integration_status as enum ('CONNECTED','NOT_CONNECTED','ACTION_REQUIRED','UNSUPPORTED','ERROR');
exception when duplicate_object then null; end $$;

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- Financial / audit history is append-only: corrections are new rows (reversals, adjustments).
create or replace function forbid_mutation() returns trigger language plpgsql as $$
begin raise exception '% is append-only (immutable financial/audit history)', tg_table_name; end $$;

-- ---------------------------------------------------------------- identity & tenancy
create table if not exists organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_demo boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- In Supabase deployments users.id equals auth.users.id.
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  display_name text not null default '',
  password_hash text,
  auth_provider text not null default 'local' check (auth_provider in ('local','supabase')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists users_email_key on users (lower(email));

create table if not exists organization_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role member_role not null default 'operator',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index if not exists organization_members_user_idx on organization_members(user_id);

-- ---------------------------------------------------------------- agents
create table if not exists agents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  agent_key text not null,
  name text not null,
  role text not null,
  avatar text not null,
  system_prompt_ref text not null,
  permitted_tools jsonb not null default '[]'::jsonb,
  requires_approval_for jsonb not null default '[]'::jsonb,
  status agent_status not null default 'IDLE',
  paused boolean not null default false,
  current_task_id uuid,
  xp integer not null default 0,
  level integer not null default 1,
  tasks_completed integer not null default 0,
  tasks_failed integer not null default 0,
  api_tokens bigint not null default 0,
  api_cost_usd numeric(14,6) not null default 0,
  operating_cost_usd numeric(14,6) not null default 0,
  metrics jsonb not null default '{}'::jsonb,
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, agent_key)
);

create table if not exists agent_memories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  agent_id uuid not null references agents(id) on delete cascade,
  kind text not null,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  importance integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_memories_agent_idx on agent_memories(org_id, agent_id, created_at desc);

create table if not exists agent_permissions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  agent_id uuid not null references agents(id) on delete cascade,
  tool text not null,
  allowed boolean not null default true,
  requires_approval boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agent_id, tool)
);

-- ---------------------------------------------------------------- campaigns
create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  official_url text,
  advertiser text not null default '',
  category campaign_category not null default 'other',
  platforms jsonb not null default '[]'::jsonb,
  rate_per_1k_usd numeric(12,4) not null default 0 check (rate_per_1k_usd >= 0),
  total_budget_usd numeric(14,2),
  remaining_budget_usd numeric(14,2),
  min_payout_usd numeric(12,2),
  max_reward_per_submission_usd numeric(12,2),
  eligibility_restrictions text not null default '',
  content_requirements text not null default '',
  required_hashtags jsonb not null default '[]'::jsonb,
  required_disclosure text not null default '',
  required_branding text not null default '',
  allows_ai_generated boolean,
  source_permission source_permission not null default 'unknown',
  source_permission_evidence text not null default '',
  submission_instructions text not null default '',
  expires_at timestamptz,
  status campaign_status not null default 'DISCOVERED',
  import_method text not null default 'manual',
  terms_text text not null default '',
  last_verified_at timestamptz,
  qualification jsonb,
  compliance jsonb,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists campaigns_org_status_idx on campaigns(org_id, status);

create table if not exists campaign_rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  rule_type text not null,
  value text not null,
  evidence text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists campaign_rules_campaign_idx on campaign_rules(campaign_id);

create table if not exists campaign_sources (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  title text not null,
  source_url text,
  rights_basis rights_basis not null,
  authorization_evidence text not null,
  attested_by uuid references users(id),
  attested_at timestamptz not null default now(),
  status text not null default 'authorized' check (status in ('pending','authorized','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists source_assets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  campaign_source_id uuid not null references campaign_sources(id) on delete cascade,
  storage_key text not null,
  original_filename text not null,
  mime_type text not null default 'video/mp4',
  size_bytes bigint not null default 0,
  sha256 text not null default '',
  duration_s numeric(12,3),
  width integer,
  height integer,
  fps numeric(8,3),
  has_audio boolean,
  probe jsonb,
  analysis jsonb,
  status text not null default 'uploaded',
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists source_assets_campaign_idx on source_assets(org_id, campaign_id);

create table if not exists transcriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  source_asset_id uuid not null references source_assets(id) on delete cascade,
  engine text not null,
  model text,
  language text,
  status text not null default 'completed',
  full_text text not null default '',
  word_count integer not null default 0,
  duration_s numeric(12,3),
  cost_usd numeric(12,6) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists transcriptions_asset_idx on transcriptions(source_asset_id);

create table if not exists transcript_segments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  transcription_id uuid not null references transcriptions(id) on delete cascade,
  idx integer not null,
  start_s numeric(12,3) not null,
  end_s numeric(12,3) not null,
  text text not null,
  speaker text,
  words jsonb not null default '[]'::jsonb,
  topic text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (transcription_id, idx)
);

-- ---------------------------------------------------------------- production
create table if not exists clip_candidates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  source_asset_id uuid not null references source_assets(id) on delete cascade,
  start_s numeric(12,3) not null,
  end_s numeric(12,3) not null,
  transcript_excerpt text not null,
  score integer not null check (score between 0 and 100),
  score_breakdown jsonb not null default '{}'::jsonb,
  suggested_title text not null default '',
  suggested_caption text not null default '',
  suggested_hashtags jsonb not null default '[]'::jsonb,
  editing_notes text not null default '',
  analyzer text not null default 'heuristic',
  status text not null default 'proposed' check (status in ('proposed','selected','dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clip_candidates_asset_idx on clip_candidates(org_id, source_asset_id, score desc);

create table if not exists clip_projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  source_asset_id uuid not null references source_assets(id) on delete cascade,
  candidate_id uuid references clip_candidates(id) on delete set null,
  title text not null,
  start_s numeric(12,3) not null,
  end_s numeric(12,3) not null,
  captions jsonb not null default '[]'::jsonb,
  caption_style jsonb not null default '{}'::jsonb,
  crop jsonb not null default '{}'::jsonb,
  hook_text text not null default '',
  cta_text text not null default '',
  export_settings jsonb not null default '{}'::jsonb,
  stage clip_stage not null default 'editing',
  experiment_tag text,
  variant text,
  viral_score integer,
  quality_score integer,
  production_cost_usd numeric(12,6) not null default 0,
  assigned_agent_key text,
  current_render_id uuid,
  revision_notes text not null default '',
  publish_caption text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_s > start_s)
);
create index if not exists clip_projects_stage_idx on clip_projects(org_id, stage);

create table if not exists render_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  clip_project_id uuid not null references clip_projects(id) on delete cascade,
  task_id uuid,
  status text not null default 'queued' check (status in ('queued','rendering','succeeded','failed')),
  params jsonb not null default '{}'::jsonb,
  error text,
  started_at timestamptz,
  finished_at timestamptz,
  ffmpeg_seconds numeric(10,3),
  cost_usd numeric(12,6) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists rendered_clips (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  clip_project_id uuid not null references clip_projects(id) on delete cascade,
  render_job_id uuid not null references render_jobs(id) on delete cascade,
  storage_key text not null,
  thumbnail_key text,
  duration_s numeric(12,3) not null,
  width integer not null,
  height integer not null,
  size_bytes bigint not null,
  sha256 text not null,
  average_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rendered_clips_hash_idx on rendered_clips(org_id, average_hash);

create table if not exists quality_reviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  clip_project_id uuid not null references clip_projects(id) on delete cascade,
  rendered_clip_id uuid not null references rendered_clips(id) on delete cascade,
  score integer not null check (score between 0 and 100),
  passed boolean not null,
  checks jsonb not null default '{}'::jsonb,
  issues jsonb not null default '[]'::jsonb,
  reviewer text not null default 'quality_inspector',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists approval_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  kind text not null check (kind in ('clip_publication','compliance_review','budget_authorization','campaign_activation','paid_service')),
  subject_table text not null,
  subject_id uuid not null,
  title text not null,
  summary text not null default '',
  payload jsonb not null default '{}'::jsonb,
  payload_hash text not null,
  status approval_status not null default 'pending',
  requested_by_agent text,
  decided_by uuid references users(id),
  decided_at timestamptz,
  decision_note text,
  signature text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists approval_requests_status_idx on approval_requests(org_id, status, created_at desc);
-- one open request per subject+kind
create unique index if not exists approval_requests_open_key on approval_requests(org_id, kind, subject_id) where status = 'pending';

-- ---------------------------------------------------------------- distribution & rewards
create table if not exists social_accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  platform platform not null,
  handle text not null,
  display_name text not null default '',
  connection text not null default 'manual' check (connection in ('manual','oauth')),
  status text not null default 'active',
  daily_post_limit integer not null default 3,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, platform, handle)
);

create table if not exists publishing_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  clip_project_id uuid not null references clip_projects(id) on delete cascade,
  rendered_clip_id uuid not null references rendered_clips(id) on delete cascade,
  approval_request_id uuid not null references approval_requests(id),
  social_account_id uuid references social_accounts(id) on delete set null,
  platform platform not null,
  mode text not null default 'manual' check (mode in ('manual','api')),
  status text not null default 'prepared' check (status in ('prepared','published','failed','cancelled')),
  caption text not null default '',
  hashtags jsonb not null default '[]'::jsonb,
  instructions text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists published_posts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  publishing_job_id uuid references publishing_jobs(id) on delete set null,
  clip_project_id uuid not null references clip_projects(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  social_account_id uuid references social_accounts(id) on delete set null,
  platform platform not null,
  url text not null,
  external_id text,
  published_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, url)
);

create table if not exists campaign_submissions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  published_post_id uuid not null references published_posts(id) on delete cascade,
  clip_project_id uuid not null references clip_projects(id) on delete cascade,
  platform platform not null,
  url text not null,
  submitted_at timestamptz,
  status submission_status not null default 'draft',
  external_reference text,
  rejection_reason text,
  total_views bigint not null default 0,
  eligible_views bigint not null default 0,
  estimated_reward_usd numeric(14,2) not null default 0,
  approved_reward_usd numeric(14,2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, url)  -- the same post can never be submitted twice to a campaign
);
create index if not exists campaign_submissions_status_idx on campaign_submissions(org_id, status);

create table if not exists view_metrics (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  published_post_id uuid not null references published_posts(id) on delete cascade,
  campaign_submission_id uuid references campaign_submissions(id) on delete set null,
  captured_at timestamptz not null default now(),
  views bigint not null default 0 check (views >= 0),
  eligible_views bigint not null default 0 check (eligible_views >= 0),
  avg_watch_seconds numeric(10,2),
  completion_rate numeric(6,4),
  likes bigint not null default 0,
  comments bigint not null default 0,
  shares bigint not null default 0,
  source text not null default 'manual' check (source in ('manual','api')),
  created_at timestamptz not null default now(),
  check (eligible_views <= views)
);
create index if not exists view_metrics_post_idx on view_metrics(published_post_id, captured_at desc);

create table if not exists reward_transactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  campaign_submission_id uuid not null references campaign_submissions(id) on delete cascade,
  kind reward_kind not null,
  amount_usd numeric(14,2) not null,
  note text not null default '',
  recorded_by uuid references users(id),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists reward_transactions_org_idx on reward_transactions(org_id, occurred_at);

-- Cash actually received. The ONLY source for "received payouts" and office progression.
create table if not exists payouts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete set null,
  campaign_submission_id uuid references campaign_submissions(id) on delete set null,
  kind text not null default 'payout' check (kind in ('payout','reversal')),
  amount_usd numeric(14,2) not null,
  currency text not null default 'USD',
  payer text not null default '',
  payout_reference text not null,
  received_at timestamptz not null,
  reconciled_at timestamptz not null default now(),
  note text not null default '',
  recorded_by uuid references users(id),
  created_at timestamptz not null default now(),
  check ((kind = 'payout' and amount_usd > 0) or (kind = 'reversal' and amount_usd < 0)),
  unique (org_id, payout_reference, kind)
);
create index if not exists payouts_org_idx on payouts(org_id, received_at);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  category expense_category not null,
  vendor text not null default '',
  amount_usd numeric(14,6) not null,
  agent_id uuid references agents(id) on delete set null,
  task_id uuid,
  campaign_id uuid references campaigns(id) on delete set null,
  description text not null default '',
  is_estimate boolean not null default false,
  incurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists expenses_org_idx on expenses(org_id, incurred_at);

-- Lean startup defaults: $0 optional paid spend, paid services not authorized.
create table if not exists budget_limits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null unique references organizations(id) on delete cascade,
  daily_spend_limit_usd numeric(12,2) not null default 0,
  paid_services_authorized boolean not null default false,
  daily_render_limit integer not null default 25,
  concurrent_jobs integer not null default 2 check (concurrent_jobs between 1 and 32),
  max_source_seconds integer not null default 10800,
  max_daily_tokens integer not null default 0,
  max_campaign_exposure_usd numeric(12,2) not null default 0,
  max_storage_bytes bigint not null default 21474836480,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists agent_achievements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  agent_id uuid references agents(id) on delete set null,
  achievement_key text not null,
  title text not null,
  description text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  unlocked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (org_id, achievement_key)
);

create table if not exists office_upgrades (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  level integer not null check (level between 1 and 7),
  name text not null,
  threshold_usd numeric(14,2) not null,
  lifetime_received_usd numeric(14,2) not null,
  unlocked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (org_id, level)
);

-- ---------------------------------------------------------------- platform
create table if not exists agent_tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete set null,
  agent_id uuid references agents(id) on delete set null,
  agent_key text not null,
  task_type text not null,
  parent_task_id uuid references agent_tasks(id) on delete set null,
  depends_on jsonb not null default '[]'::jsonb,
  priority integer not null default 50,
  status task_status not null default 'queued',
  input_payload jsonb not null default '{}'::jsonb,
  output_schema text not null default '',
  output_payload jsonb,
  error text,
  retry_count integer not null default 0,
  max_retries integer not null default 3,
  run_after timestamptz not null default now(),
  deadline timestamptz,
  cost_ceiling_usd numeric(12,4) not null default 0,
  cost_usd numeric(12,6) not null default 0,
  requires_approval boolean not null default false,
  approval_request_id uuid references approval_requests(id) on delete set null,
  idempotency_key text not null,
  lease_expires_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, idempotency_key)
);
create index if not exists agent_tasks_claim_idx on agent_tasks(org_id, status, priority desc, run_after);
create index if not exists agent_tasks_agent_idx on agent_tasks(org_id, agent_key, created_at desc);

create table if not exists agent_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  agent_key text,
  task_id uuid,
  campaign_id uuid,
  event_type text not null,
  level text not null default 'info' check (level in ('info','success','warn','error')),
  message text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists agent_events_org_idx on agent_events(org_id, created_at desc);

create table if not exists integration_connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  provider text not null,
  status integration_status not null default 'NOT_CONNECTED',
  encrypted_credentials text,           -- AES-256-GCM, key never leaves the server
  scopes jsonb not null default '[]'::jsonb,
  last_success_at timestamptz,
  last_tested_at timestamptz,
  last_error text,
  usage_count integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, provider)
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  actor_type text not null check (actor_type in ('user','agent','system')),
  actor_id text not null,
  action text not null,
  subject_table text,
  subject_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_org_idx on audit_logs(org_id, created_at desc);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid references users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notifications_org_idx on notifications(org_id, created_at desc);

-- ---------------------------------------------------------------- triggers
do $$
declare t text;
begin
  foreach t in array array['organizations','users','organization_members','agents','agent_memories','agent_permissions','campaigns','campaign_rules','campaign_sources','source_assets','transcriptions','transcript_segments','clip_candidates','clip_projects','render_jobs','rendered_clips','quality_reviews','approval_requests','social_accounts','publishing_jobs','published_posts','campaign_submissions','budget_limits','agent_tasks','integration_connections','notifications']
  loop
    execute format('drop trigger if exists %I_updated_at on %I', t, t);
    execute format('create trigger %I_updated_at before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
  foreach t in array array['reward_transactions','payouts','expenses','audit_logs','view_metrics','agent_events']
  loop
    execute format('drop trigger if exists %I_immutable on %I', t, t);
    execute format('create trigger %I_immutable before update or delete on %I for each row execute function forbid_mutation()', t, t);
  end loop;
end $$;
