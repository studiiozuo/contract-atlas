-- Plain-Postgres stand-in for what Supabase provides: roles + auth.uid() from the JWT claim.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- Like Supabase: new tables are granted to API roles at creation; migrations then narrow them.
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
