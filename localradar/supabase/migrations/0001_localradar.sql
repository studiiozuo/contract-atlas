-- LOCALRADAR schema.
-- Privacy model: this database stores the user's OWN workspace — Google place IDs
-- (which Google permits caching indefinitely), pipeline stage, private notes,
-- campaigns, preferences, agent audit logs and usage estimates. It deliberately does
-- NOT store Google business content (names, addresses, phones, ratings, photos):
-- those are re-fetched on demand to respect Google Maps Platform caching terms.
-- Every user table has row-level security restricted to auth.uid().

create extension if not exists pgcrypto;

-- ── profiles ───────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── saved place references (IDs only) ──────────────────────────────────────
create table if not exists public.saved_place_references (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  place_id text not null check (place_id ~ '^[A-Za-z0-9_-]+$' and char_length(place_id) between 10 and 300),
  stage text not null default 'saved' check (stage in ('discovered','saved','researching','contacted','interested','proposal_sent','closed','not_interested')),
  favorite boolean not null default false,
  label text check (char_length(label) <= 200), -- user-entered label only
  saved_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  contacted_at timestamptz,
  unique (user_id, place_id)
);

-- ── search preferences ─────────────────────────────────────────────────────
create table if not exists public.search_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  params jsonb not null default '{}'::jsonb,
  filters jsonb not null default '{}'::jsonb,
  sort text,
  saved_searches jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- ── search sessions (audit: what was searched, not what was found) ─────────
create table if not exists public.search_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  location_label text,
  center_lat double precision not null check (center_lat between -90 and 90),
  center_lng double precision not null check (center_lng between -180 and 180),
  radius_miles numeric not null check (radius_miles > 0 and radius_miles <= 31),
  category_ids text[] not null default '{}',
  custom_keywords text[] not null default '{}',
  result_count integer not null default 0,
  request_count integer not null default 0,
  mode text not null check (mode in ('live','demo')),
  created_at timestamptz not null default now()
);

-- ── campaigns ──────────────────────────────────────────────────────────────
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category_ids text[] not null default '{}',
  radius_miles numeric,
  require_no_website boolean not null default false,
  require_phone boolean not null default false,
  min_rating numeric not null default 0,
  notes text not null default '' check (char_length(notes) <= 4000),
  created_at timestamptz not null default now()
);

create table if not exists public.campaign_members (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  place_id text not null check (place_id ~ '^[A-Za-z0-9_-]+$' and char_length(place_id) between 10 and 300),
  added_at timestamptz not null default now(),
  primary key (campaign_id, place_id)
);

-- ── private notes ──────────────────────────────────────────────────────────
create table if not exists public.user_business_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  place_id text not null check (place_id ~ '^[A-Za-z0-9_-]+$' and char_length(place_id) between 10 and 300),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- ── agent audit trail ──────────────────────────────────────────────────────
create table if not exists public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  agent text not null check (agent in ('scout','atlas','hunter','analyst','archivist','commander')),
  kind text not null,
  status text not null check (status in ('queued','running','waiting_approval','completed','failed','cancelled')),
  input jsonb not null default '{}'::jsonb,
  result jsonb,
  external_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid references public.agent_tasks (id) on delete cascade,
  agent text not null,
  level text not null check (level in ('info','warn','error','success')),
  message text not null check (char_length(message) <= 1000),
  created_at timestamptz not null default now()
);

-- ── usage ledger (estimates; written by the server with the service role) ─
create table if not exists public.api_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  sku text not null,
  requests integer not null default 1 check (requests > 0),
  estimated_cost numeric(12,6) not null default 0,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);

-- Global settings (user_id null, server-managed) — e.g. key 'budget'.
create table if not exists public.application_settings (
  key text primary key,
  user_id uuid references auth.users (id) on delete cascade,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ── indexes ────────────────────────────────────────────────────────────────
create index if not exists saved_refs_user_idx on public.saved_place_references (user_id, updated_at desc);
create index if not exists notes_user_place_idx on public.user_business_notes (user_id, place_id);
create index if not exists sessions_user_idx on public.search_sessions (user_id, created_at desc);
create index if not exists tasks_user_idx on public.agent_tasks (user_id, created_at desc);
create index if not exists events_task_idx on public.agent_events (task_id);
create index if not exists usage_created_idx on public.api_usage (created_at desc);
create index if not exists members_user_idx on public.campaign_members (user_id);

-- ── row-level security ─────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.saved_place_references enable row level security;
alter table public.search_preferences enable row level security;
alter table public.search_sessions enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.user_business_notes enable row level security;
alter table public.agent_tasks enable row level security;
alter table public.agent_events enable row level security;
alter table public.api_usage enable row level security;
alter table public.application_settings enable row level security;

create policy "own profile" on public.profiles
  for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['saved_place_references','search_preferences','search_sessions','campaigns',
                           'campaign_members','user_business_notes','agent_tasks','agent_events']
  loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
                    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- campaign members may only reference the user's own campaigns
create policy "member of own campaign" on public.campaign_members as restrictive
  for insert to authenticated
  with check (exists (select 1 from public.campaigns c where c.id = campaign_id and c.user_id = (select auth.uid())));

-- Users may read their own usage; only the server (service role, bypasses RLS) writes it.
create policy "read own usage" on public.api_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- Users may read their own per-user settings; global rows (user_id null) are server-only.
create policy "read own settings" on public.application_settings
  for select to authenticated using (user_id = (select auth.uid()));
