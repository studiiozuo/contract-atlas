-- Graphic Tee AI — initial schema.
-- Every collection is a table of (id, data jsonb, status, updated_at). The application owns the document shape
-- (src/lib/types.ts); `status` is denormalised so the task queue can claim work with a conditional update.
-- Access: ONLY the server, via the service-role key. Row Level Security is enabled on every table with no
-- policies for anon/authenticated roles, so the public anon key can read or write nothing.

create table if not exists public.users (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists users_status_idx on public.users (status);
alter table public.users enable row level security;
create table if not exists public.agents (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists agents_status_idx on public.agents (status);
alter table public.agents enable row level security;
create table if not exists public.agent_tasks (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists agent_tasks_status_idx on public.agent_tasks (status);
alter table public.agent_tasks enable row level security;
create table if not exists public.batches (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists batches_status_idx on public.batches (status);
alter table public.batches enable row level security;
create table if not exists public.job_events (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists job_events_status_idx on public.job_events (status);
alter table public.job_events enable row level security;
create table if not exists public.trends (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists trends_status_idx on public.trends (status);
alter table public.trends enable row level security;
create table if not exists public.collections (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists collections_status_idx on public.collections (status);
alter table public.collections enable row level security;
create table if not exists public.designs (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists designs_status_idx on public.designs (status);
alter table public.designs enable row level security;
create table if not exists public.design_versions (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists design_versions_status_idx on public.design_versions (status);
alter table public.design_versions enable row level security;
create table if not exists public.design_approvals (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists design_approvals_status_idx on public.design_approvals (status);
alter table public.design_approvals enable row level security;
create table if not exists public.approval_tokens (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists approval_tokens_status_idx on public.approval_tokens (status);
alter table public.approval_tokens enable row level security;
create table if not exists public.graphic_assets (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists graphic_assets_status_idx on public.graphic_assets (status);
alter table public.graphic_assets enable row level security;
create table if not exists public.products (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists products_status_idx on public.products (status);
alter table public.products enable row level security;
create table if not exists public.supplier_products (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists supplier_products_status_idx on public.supplier_products (status);
alter table public.supplier_products enable row level security;
create table if not exists public.supplier_mappings (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists supplier_mappings_status_idx on public.supplier_mappings (status);
alter table public.supplier_mappings enable row level security;
create table if not exists public.store_connections (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists store_connections_status_idx on public.store_connections (status);
alter table public.store_connections enable row level security;
create table if not exists public.channel_listings (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists channel_listings_status_idx on public.channel_listings (status);
alter table public.channel_listings enable row level security;
create table if not exists public.orders (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists orders_status_idx on public.orders (status);
alter table public.orders enable row level security;
create table if not exists public.fulfillment_events (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists fulfillment_events_status_idx on public.fulfillment_events (status);
alter table public.fulfillment_events enable row level security;
create table if not exists public.marketing_campaigns (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists marketing_campaigns_status_idx on public.marketing_campaigns (status);
alter table public.marketing_campaigns enable row level security;
create table if not exists public.marketing_assets (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists marketing_assets_status_idx on public.marketing_assets (status);
alter table public.marketing_assets enable row level security;
create table if not exists public.customer_inquiries (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists customer_inquiries_status_idx on public.customer_inquiries (status);
alter table public.customer_inquiries enable row level security;
create table if not exists public.sales_metrics (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists sales_metrics_status_idx on public.sales_metrics (status);
alter table public.sales_metrics enable row level security;
create table if not exists public.expenses (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists expenses_status_idx on public.expenses (status);
alter table public.expenses enable row level security;
create table if not exists public.notifications (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists notifications_status_idx on public.notifications (status);
alter table public.notifications enable row level security;
create table if not exists public.audit_logs (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists audit_logs_status_idx on public.audit_logs (status);
alter table public.audit_logs enable row level security;
create table if not exists public.settings (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists settings_status_idx on public.settings (status);
alter table public.settings enable row level security;
create table if not exists public.secrets (
  id text primary key,
  data jsonb not null,
  status text,
  updated_at timestamptz not null default now()
);
create index if not exists secrets_status_idx on public.secrets (status);
alter table public.secrets enable row level security;

-- Extra indexes for hot paths
create index if not exists agent_tasks_agent_idx on public.agent_tasks ((data->>'agentId'));
create index if not exists agent_tasks_run_after_idx on public.agent_tasks ((data->>'runAfter')) where status = 'pending';
create index if not exists job_events_at_idx on public.job_events ((data->>'at'));
create index if not exists design_versions_design_idx on public.design_versions ((data->>'designId'));
create index if not exists design_approvals_design_idx on public.design_approvals ((data->>'designId'));
create unique index if not exists orders_channel_external_idx on public.orders ((data->>'channel'), (data->>'externalId')); -- duplicate-order prevention
create index if not exists audit_logs_at_idx on public.audit_logs ((data->>'at'));

-- Approved design versions are immutable: reject any update that changes a locked version's artwork.
create or replace function public.protect_locked_versions() returns trigger language plpgsql as $$
begin
  if (old.data->>'locked')::boolean is true and (new.data->>'artworkSha256') is distinct from (old.data->>'artworkSha256') then
    raise exception 'design version % is locked (approved) and cannot be modified', old.id;
  end if;
  return new;
end $$;
drop trigger if exists design_versions_locked on public.design_versions;
create trigger design_versions_locked before update on public.design_versions for each row execute function public.protect_locked_versions();

-- Private storage bucket for artwork, mockups and imported media. Files are served only through the app's
-- signed, expiring /api/assets URLs; the bucket is never public.
insert into storage.buckets (id, name, public) values ('assets', 'assets', false) on conflict (id) do nothing;
