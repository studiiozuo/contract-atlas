-- PixelSpun Workforce schema (generated from src/lib/pw/store.ts PW_COLLECTIONS / PROJECTED).
-- Every table is partitioned by env ('demo' | 'live'): the primary key AND every foreign key include env,
-- so a live record can never reference demonstration data. Documents live in `data jsonb`; columns used for
-- joins, filters and integrity are projected alongside it by the app.
-- Run after 0001_init.sql. Safe to re-run (IF NOT EXISTS / OR REPLACE).

create table if not exists pw_schema_version (version int primary key, applied_at timestamptz default now());
insert into pw_schema_version (version) values (2) on conflict do nothing;

create table if not exists pw_organizations (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_users (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  auth_user_id uuid,
  primary key (env, id)
);
create table if not exists pw_departments (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_agents (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  department_id text,
  supervisor_id text,
  primary key (env, id)
);
create table if not exists pw_agent_levels (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_agent_skills (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_agent_memories (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_agent_events (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  task_id text,
  at timestamptz,
  primary key (env, id)
);
create table if not exists pw_agent_experience_transactions (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  idempotency_key text,
  primary key (env, id)
);
create table if not exists pw_agent_achievements (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_agent_promotions (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_agent_workstations (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_agent_training (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_opportunities (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_marketplace_accounts (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_proposals (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  opportunity_id text,
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_clients (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_contracts (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id text,
  opportunity_id text,
  primary key (env, id)
);
create table if not exists pw_projects (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id text,
  contract_id text,
  stage text,
  portal_token text,
  primary key (env, id)
);
create table if not exists pw_tasks (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id text,
  agent_id text,
  status text,
  primary key (env, id)
);
create table if not exists pw_task_dependencies (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  task_id text,
  depends_on text,
  primary key (env, id)
);
create table if not exists pw_task_assignments (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  task_id text,
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_task_execution_logs (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  task_id text,
  agent_id text,
  primary key (env, id)
);
create table if not exists pw_deliverables (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id text,
  task_id text,
  primary key (env, id)
);
create table if not exists pw_quality_reviews (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id text,
  task_id text,
  reviewer_agent_id text,
  primary key (env, id)
);
create table if not exists pw_approvals (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text,
  kind text,
  primary key (env, id)
);
create table if not exists pw_invoices (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id text,
  client_id text,
  primary key (env, id)
);
create table if not exists pw_payments (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id text,
  reference text,
  status text,
  primary key (env, id)
);
create table if not exists pw_refunds (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  payment_id text,
  primary key (env, id)
);
create table if not exists pw_expenses (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_api_usage (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  agent_id text,
  task_id text,
  at timestamptz,
  primary key (env, id)
);
create table if not exists pw_revenue_transactions (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  payment_id text,
  primary key (env, id)
);
create table if not exists pw_headquarters_levels (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_headquarters_upgrades (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_integrations (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_system_settings (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_audit_logs (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_orders (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  portal_token text,
  stripe_session_id text,
  primary key (env, id)
);
create table if not exists pw_notifications (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (env, id)
);
create table if not exists pw_jobs (
  id text not null,
  env text not null check (env in ('demo','live')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  idempotency_key text,
  status text,
  run_after timestamptz,
  lease_until timestamptz,
  primary key (env, id)
);

-- Foreign keys (deferrable so batched upserts can arrive in any order within a transaction)
do $$ begin alter table pw_agents add constraint fk_agents_department_id foreign key (env, department_id) references pw_departments (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agents add constraint fk_agents_supervisor_id foreign key (env, supervisor_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agent_skills add constraint fk_agent_skills_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agent_memories add constraint fk_agent_memories_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agent_events add constraint fk_agent_events_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agent_experience_transactions add constraint fk_agent_experience_transactions_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agent_achievements add constraint fk_agent_achievements_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agent_promotions add constraint fk_agent_promotions_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agent_workstations add constraint fk_agent_workstations_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_agent_training add constraint fk_agent_training_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_proposals add constraint fk_proposals_opportunity_id foreign key (env, opportunity_id) references pw_opportunities (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_proposals add constraint fk_proposals_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_contracts add constraint fk_contracts_client_id foreign key (env, client_id) references pw_clients (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_contracts add constraint fk_contracts_opportunity_id foreign key (env, opportunity_id) references pw_opportunities (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_projects add constraint fk_projects_client_id foreign key (env, client_id) references pw_clients (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_projects add constraint fk_projects_contract_id foreign key (env, contract_id) references pw_contracts (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_tasks add constraint fk_tasks_project_id foreign key (env, project_id) references pw_projects (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_tasks add constraint fk_tasks_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_task_dependencies add constraint fk_task_dependencies_task_id foreign key (env, task_id) references pw_tasks (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_task_dependencies add constraint fk_task_dependencies_depends_on foreign key (env, depends_on) references pw_tasks (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_task_assignments add constraint fk_task_assignments_task_id foreign key (env, task_id) references pw_tasks (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_task_assignments add constraint fk_task_assignments_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_task_execution_logs add constraint fk_task_execution_logs_task_id foreign key (env, task_id) references pw_tasks (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_deliverables add constraint fk_deliverables_project_id foreign key (env, project_id) references pw_projects (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_deliverables add constraint fk_deliverables_task_id foreign key (env, task_id) references pw_tasks (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_quality_reviews add constraint fk_quality_reviews_project_id foreign key (env, project_id) references pw_projects (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_quality_reviews add constraint fk_quality_reviews_task_id foreign key (env, task_id) references pw_tasks (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_invoices add constraint fk_invoices_project_id foreign key (env, project_id) references pw_projects (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_invoices add constraint fk_invoices_client_id foreign key (env, client_id) references pw_clients (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_payments add constraint fk_payments_project_id foreign key (env, project_id) references pw_projects (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_refunds add constraint fk_refunds_payment_id foreign key (env, payment_id) references pw_payments (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_api_usage add constraint fk_api_usage_agent_id foreign key (env, agent_id) references pw_agents (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;
do $$ begin alter table pw_revenue_transactions add constraint fk_revenue_transactions_payment_id foreign key (env, payment_id) references pw_payments (env, id) deferrable initially deferred; exception when duplicate_object then null; end $$;

-- Indexes
create index if not exists ix_pw_agents_department_id on pw_agents (env, department_id);
create index if not exists ix_pw_agents_supervisor_id on pw_agents (env, supervisor_id);
create index if not exists ix_pw_agent_skills_agent_id on pw_agent_skills (env, agent_id);
create index if not exists ix_pw_agent_memories_agent_id on pw_agent_memories (env, agent_id);
create index if not exists ix_pw_agent_events_agent_id on pw_agent_events (env, agent_id);
create index if not exists ix_pw_agent_events_task_id on pw_agent_events (env, task_id);
create index if not exists ix_pw_agent_events_at on pw_agent_events (env, at);
create index if not exists ix_pw_agent_experience_transactions_agent_id on pw_agent_experience_transactions (env, agent_id);
create index if not exists ix_pw_agent_experience_transactions_idempotency_key on pw_agent_experience_transactions (env, idempotency_key);
create index if not exists ix_pw_agent_achievements_agent_id on pw_agent_achievements (env, agent_id);
create index if not exists ix_pw_agent_promotions_agent_id on pw_agent_promotions (env, agent_id);
create index if not exists ix_pw_agent_workstations_agent_id on pw_agent_workstations (env, agent_id);
create index if not exists ix_pw_agent_training_agent_id on pw_agent_training (env, agent_id);
create index if not exists ix_pw_proposals_opportunity_id on pw_proposals (env, opportunity_id);
create index if not exists ix_pw_proposals_agent_id on pw_proposals (env, agent_id);
create index if not exists ix_pw_contracts_client_id on pw_contracts (env, client_id);
create index if not exists ix_pw_contracts_opportunity_id on pw_contracts (env, opportunity_id);
create index if not exists ix_pw_projects_client_id on pw_projects (env, client_id);
create index if not exists ix_pw_projects_contract_id on pw_projects (env, contract_id);
create index if not exists ix_pw_projects_stage on pw_projects (env, stage);
create index if not exists ix_pw_projects_portal_token on pw_projects (env, portal_token);
create index if not exists ix_pw_tasks_project_id on pw_tasks (env, project_id);
create index if not exists ix_pw_tasks_agent_id on pw_tasks (env, agent_id);
create index if not exists ix_pw_tasks_status on pw_tasks (env, status);
create index if not exists ix_pw_task_dependencies_task_id on pw_task_dependencies (env, task_id);
create index if not exists ix_pw_task_dependencies_depends_on on pw_task_dependencies (env, depends_on);
create index if not exists ix_pw_task_assignments_task_id on pw_task_assignments (env, task_id);
create index if not exists ix_pw_task_assignments_agent_id on pw_task_assignments (env, agent_id);
create index if not exists ix_pw_task_execution_logs_task_id on pw_task_execution_logs (env, task_id);
create index if not exists ix_pw_task_execution_logs_agent_id on pw_task_execution_logs (env, agent_id);
create index if not exists ix_pw_deliverables_project_id on pw_deliverables (env, project_id);
create index if not exists ix_pw_deliverables_task_id on pw_deliverables (env, task_id);
create index if not exists ix_pw_quality_reviews_project_id on pw_quality_reviews (env, project_id);
create index if not exists ix_pw_quality_reviews_task_id on pw_quality_reviews (env, task_id);
create index if not exists ix_pw_quality_reviews_reviewer_agent_id on pw_quality_reviews (env, reviewer_agent_id);
create index if not exists ix_pw_approvals_status on pw_approvals (env, status);
create index if not exists ix_pw_approvals_kind on pw_approvals (env, kind);
create index if not exists ix_pw_invoices_project_id on pw_invoices (env, project_id);
create index if not exists ix_pw_invoices_client_id on pw_invoices (env, client_id);
create index if not exists ix_pw_payments_project_id on pw_payments (env, project_id);
create index if not exists ix_pw_payments_reference on pw_payments (env, reference);
create index if not exists ix_pw_payments_status on pw_payments (env, status);
create index if not exists ix_pw_refunds_payment_id on pw_refunds (env, payment_id);
create index if not exists ix_pw_api_usage_agent_id on pw_api_usage (env, agent_id);
create index if not exists ix_pw_api_usage_task_id on pw_api_usage (env, task_id);
create index if not exists ix_pw_api_usage_at on pw_api_usage (env, at);
create index if not exists ix_pw_revenue_transactions_payment_id on pw_revenue_transactions (env, payment_id);
create index if not exists ix_pw_orders_portal_token on pw_orders (env, portal_token);
create index if not exists ix_pw_orders_stripe_session_id on pw_orders (env, stripe_session_id);
create index if not exists ix_pw_jobs_idempotency_key on pw_jobs (env, idempotency_key);
create index if not exists ix_pw_jobs_status on pw_jobs (env, status);
create index if not exists ix_pw_jobs_run_after on pw_jobs (env, run_after);
create index if not exists ix_pw_jobs_lease_until on pw_jobs (env, lease_until);
create index if not exists ix_pw_agent_events_recent on pw_agent_events (env, at desc);
create unique index if not exists ux_pw_xp_idem on pw_agent_experience_transactions (env, idempotency_key);
create unique index if not exists ux_pw_payments_ref on pw_payments (env, reference);
create unique index if not exists ux_pw_projects_portal on pw_projects (portal_token) where portal_token is not null;
create unique index if not exists ux_pw_orders_portal on pw_orders (portal_token) where portal_token is not null;
create unique index if not exists ux_pw_jobs_idem_active on pw_jobs (env, idempotency_key) where status not in ('dead','failed');
create index if not exists ix_pw_jobs_claim on pw_jobs (env, status, run_after);

-- Append-only ledgers: XP transactions, audit logs, revenue transactions.
create or replace function pw_block_mutation() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and old.env = 'demo' and current_setting('pw.allow_reset', true) = 'on' then return old; end if;
  raise exception '% is append-only', tg_table_name;
end $$;
do $$ declare t text; begin
  foreach t in array array['pw_agent_experience_transactions','pw_audit_logs','pw_revenue_transactions'] loop
    execute format('drop trigger if exists trg_%s_immutable on %s', t, t);
    execute format('create trigger trg_%s_immutable before update or delete on %s for each row execute function pw_block_mutation()', t, t);
  end loop;
end $$;

-- Atomic job lease (FOR UPDATE SKIP LOCKED): queued jobs that are due, or leased jobs whose lease expired.
create or replace function pw_claim_job(p_env text, p_lease_seconds int)
returns setof pw_jobs language plpgsql as $$
begin
  return query
  update pw_jobs j set
    status = 'leased',
    lease_until = now() + make_interval(secs => p_lease_seconds),
    updated_at = now(),
    data = j.data || jsonb_build_object(
      'status', 'leased',
      'attempts', coalesce((j.data->>'attempts')::int, 0) + 1,
      'leaseUntil', to_char((now() + make_interval(secs => p_lease_seconds)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
  where (j.env, j.id) = (
    select env, id from pw_jobs
    where env = p_env and ((status = 'queued' and run_after <= now()) or (status = 'leased' and lease_until < now()))
    order by run_after limit 1 for update skip locked)
  returning j.*;
end $$;

-- Demo reset only (live data can never be bulk-deleted through the app).
create or replace function pw_reset_demo_collection(p_table text) returns void language plpgsql security definer as $$
begin
  if p_table !~ '^pw_[a-z_]+$' then raise exception 'bad table'; end if;
  perform set_config('pw.allow_reset', 'on', true);
  execute format('delete from %I where env = ''demo''', p_table);
  perform set_config('pw.allow_reset', 'off', true);
end $$;
revoke all on function pw_reset_demo_collection(text) from public, anon, authenticated;
revoke all on function pw_claim_job(text, int) from public, anon, authenticated;

-- Row-level security. The server uses the service-role key (bypasses RLS). Authenticated organisation members
-- (pw_users.auth_user_id = auth.uid()) may READ their organisation's rows for realtime dashboards; customers and
-- anonymous users have no access (the customer portal is served by the server with token checks).
alter table pw_organizations enable row level security;
do $$ begin create policy pw_member_read on pw_organizations for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_organizations.env)); exception when duplicate_object then null; end $$;
alter table pw_users enable row level security;
do $$ begin create policy pw_member_read on pw_users for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_users.env)); exception when duplicate_object then null; end $$;
alter table pw_departments enable row level security;
do $$ begin create policy pw_member_read on pw_departments for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_departments.env)); exception when duplicate_object then null; end $$;
alter table pw_agents enable row level security;
do $$ begin create policy pw_member_read on pw_agents for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agents.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_levels enable row level security;
do $$ begin create policy pw_member_read on pw_agent_levels for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_levels.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_skills enable row level security;
do $$ begin create policy pw_member_read on pw_agent_skills for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_skills.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_memories enable row level security;
do $$ begin create policy pw_member_read on pw_agent_memories for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_memories.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_events enable row level security;
do $$ begin create policy pw_member_read on pw_agent_events for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_events.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_experience_transactions enable row level security;
do $$ begin create policy pw_member_read on pw_agent_experience_transactions for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_experience_transactions.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_achievements enable row level security;
do $$ begin create policy pw_member_read on pw_agent_achievements for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_achievements.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_promotions enable row level security;
do $$ begin create policy pw_member_read on pw_agent_promotions for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_promotions.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_workstations enable row level security;
do $$ begin create policy pw_member_read on pw_agent_workstations for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_workstations.env)); exception when duplicate_object then null; end $$;
alter table pw_agent_training enable row level security;
do $$ begin create policy pw_member_read on pw_agent_training for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_agent_training.env)); exception when duplicate_object then null; end $$;
alter table pw_opportunities enable row level security;
do $$ begin create policy pw_member_read on pw_opportunities for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_opportunities.env)); exception when duplicate_object then null; end $$;
alter table pw_marketplace_accounts enable row level security;
do $$ begin create policy pw_member_read on pw_marketplace_accounts for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_marketplace_accounts.env)); exception when duplicate_object then null; end $$;
alter table pw_proposals enable row level security;
do $$ begin create policy pw_member_read on pw_proposals for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_proposals.env)); exception when duplicate_object then null; end $$;
alter table pw_clients enable row level security;
do $$ begin create policy pw_member_read on pw_clients for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_clients.env)); exception when duplicate_object then null; end $$;
alter table pw_contracts enable row level security;
do $$ begin create policy pw_member_read on pw_contracts for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_contracts.env)); exception when duplicate_object then null; end $$;
alter table pw_projects enable row level security;
do $$ begin create policy pw_member_read on pw_projects for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_projects.env)); exception when duplicate_object then null; end $$;
alter table pw_tasks enable row level security;
do $$ begin create policy pw_member_read on pw_tasks for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_tasks.env)); exception when duplicate_object then null; end $$;
alter table pw_task_dependencies enable row level security;
do $$ begin create policy pw_member_read on pw_task_dependencies for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_task_dependencies.env)); exception when duplicate_object then null; end $$;
alter table pw_task_assignments enable row level security;
do $$ begin create policy pw_member_read on pw_task_assignments for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_task_assignments.env)); exception when duplicate_object then null; end $$;
alter table pw_task_execution_logs enable row level security;
do $$ begin create policy pw_member_read on pw_task_execution_logs for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_task_execution_logs.env)); exception when duplicate_object then null; end $$;
alter table pw_deliverables enable row level security;
do $$ begin create policy pw_member_read on pw_deliverables for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_deliverables.env)); exception when duplicate_object then null; end $$;
alter table pw_quality_reviews enable row level security;
do $$ begin create policy pw_member_read on pw_quality_reviews for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_quality_reviews.env)); exception when duplicate_object then null; end $$;
alter table pw_approvals enable row level security;
do $$ begin create policy pw_member_read on pw_approvals for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_approvals.env)); exception when duplicate_object then null; end $$;
alter table pw_invoices enable row level security;
do $$ begin create policy pw_member_read on pw_invoices for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_invoices.env)); exception when duplicate_object then null; end $$;
alter table pw_payments enable row level security;
do $$ begin create policy pw_member_read on pw_payments for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_payments.env)); exception when duplicate_object then null; end $$;
alter table pw_refunds enable row level security;
do $$ begin create policy pw_member_read on pw_refunds for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_refunds.env)); exception when duplicate_object then null; end $$;
alter table pw_expenses enable row level security;
do $$ begin create policy pw_member_read on pw_expenses for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_expenses.env)); exception when duplicate_object then null; end $$;
alter table pw_api_usage enable row level security;
do $$ begin create policy pw_member_read on pw_api_usage for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_api_usage.env)); exception when duplicate_object then null; end $$;
alter table pw_revenue_transactions enable row level security;
do $$ begin create policy pw_member_read on pw_revenue_transactions for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_revenue_transactions.env)); exception when duplicate_object then null; end $$;
alter table pw_headquarters_levels enable row level security;
do $$ begin create policy pw_member_read on pw_headquarters_levels for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_headquarters_levels.env)); exception when duplicate_object then null; end $$;
alter table pw_headquarters_upgrades enable row level security;
do $$ begin create policy pw_member_read on pw_headquarters_upgrades for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_headquarters_upgrades.env)); exception when duplicate_object then null; end $$;
alter table pw_integrations enable row level security;
do $$ begin create policy pw_member_read on pw_integrations for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_integrations.env)); exception when duplicate_object then null; end $$;
alter table pw_system_settings enable row level security;
do $$ begin create policy pw_member_read on pw_system_settings for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_system_settings.env)); exception when duplicate_object then null; end $$;
alter table pw_audit_logs enable row level security;
do $$ begin create policy pw_member_read on pw_audit_logs for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_audit_logs.env)); exception when duplicate_object then null; end $$;
alter table pw_orders enable row level security;
do $$ begin create policy pw_member_read on pw_orders for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_orders.env)); exception when duplicate_object then null; end $$;
alter table pw_notifications enable row level security;
do $$ begin create policy pw_member_read on pw_notifications for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_notifications.env)); exception when duplicate_object then null; end $$;
alter table pw_jobs enable row level security;
do $$ begin create policy pw_member_read on pw_jobs for select to authenticated using (exists (select 1 from pw_users u where u.auth_user_id = auth.uid() and u.env = pw_jobs.env)); exception when duplicate_object then null; end $$;

-- Realtime subscriptions for the live console.
do $$ declare t text; begin
  foreach t in array array['pw_agent_events','pw_approvals','pw_notifications','pw_tasks','pw_projects'] loop
    begin execute format('alter publication supabase_realtime add table %I', t); exception when others then null; end;
  end loop;
end $$;
