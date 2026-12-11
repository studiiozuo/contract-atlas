-- Row-level security: organization-level data isolation.
-- The Next.js server connects with a privileged role (service role / table owner) and scopes every
-- query by org_id itself. These policies are the second wall: any connection that uses the
-- Supabase `authenticated` role (a browser with an anon key + user JWT, a misconfigured client)
-- can only ever see rows of organizations the user belongs to, and can never edit ledger history.
-- Requires auth.uid() (provided by Supabase; tests/db/setup.sql stubs it for plain Postgres).

create or replace function public.is_org_member(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organization_members m where m.org_id = target and m.user_id = auth.uid());
$$;

create or replace function public.has_org_role(target uuid, roles member_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from organization_members m where m.org_id = target and m.user_id = auth.uid() and m.role = any(roles));
$$;

alter table organizations enable row level security;
drop policy if exists org_select on organizations;
create policy org_select on organizations for select to authenticated using (public.is_org_member(id));
drop policy if exists org_update on organizations;
create policy org_update on organizations for update to authenticated
  using (public.has_org_role(id, array['owner','admin']::member_role[]));

alter table users enable row level security;
drop policy if exists users_select on users;
create policy users_select on users for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from organization_members a join organization_members b on a.org_id = b.org_id
    where a.user_id = auth.uid() and b.user_id = users.id));
drop policy if exists users_update_self on users;
create policy users_update_self on users for update to authenticated using (id = auth.uid());

alter table organization_members enable row level security;
drop policy if exists members_select on organization_members;
create policy members_select on organization_members for select to authenticated using (public.is_org_member(org_id));
drop policy if exists members_admin on organization_members;
create policy members_admin on organization_members for all to authenticated
  using (public.has_org_role(org_id, array['owner','admin']::member_role[]))
  with check (public.has_org_role(org_id, array['owner','admin']::member_role[]));

do $$
declare t text;
begin
  -- Mutable tenant tables: members read; operators and above write.
  foreach t in array array['agents','agent_memories','agent_permissions','campaigns','campaign_rules','campaign_sources','source_assets','transcriptions','transcript_segments','clip_candidates','clip_projects','render_jobs','rendered_clips','quality_reviews','approval_requests','social_accounts','publishing_jobs','published_posts','campaign_submissions','budget_limits','agent_achievements','office_upgrades','agent_tasks','integration_connections','notifications']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I_select on %I', t, t);
    execute format('create policy %I_select on %I for select to authenticated using (public.is_org_member(org_id))', t, t);
    execute format('drop policy if exists %I_write on %I', t, t);
    execute format($p$create policy %I_write on %I for all to authenticated
      using (public.has_org_role(org_id, array['owner','admin','operator']::member_role[]))
      with check (public.has_org_role(org_id, array['owner','admin','operator']::member_role[]))$p$, t, t);
  end loop;
  -- Append-only tables: members read; operators insert; nobody updates or deletes (also trigger-enforced).
  foreach t in array array['reward_transactions','payouts','expenses','audit_logs','view_metrics','agent_events']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I_select on %I', t, t);
    execute format('create policy %I_select on %I for select to authenticated using (public.is_org_member(org_id))', t, t);
    execute format('drop policy if exists %I_insert on %I', t, t);
    execute format($p$create policy %I_insert on %I for insert to authenticated
      with check (public.has_org_role(org_id, array['owner','admin','operator']::member_role[]))$p$, t, t);
  end loop;
end $$;

-- Secrets never reach a client role, even a member's: no column grant on credential/password fields.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on integration_connections from authenticated;
    grant select (id, org_id, provider, status, scopes, last_success_at, last_tested_at, last_error, usage_count, metadata, created_at, updated_at)
      on integration_connections to authenticated;
    revoke all on users from authenticated;
    grant select (id, email, display_name, auth_provider, created_at, updated_at) on users to authenticated;
    grant update (display_name) on users to authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
  end if;
end $$;
