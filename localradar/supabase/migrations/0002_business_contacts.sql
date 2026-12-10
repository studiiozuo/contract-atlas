-- LOCALRADAR: owner / email the user entered for a business.
-- Google Places does not return owner names or emails, so this table only ever holds
-- what the signed-in user typed in themselves. Keyed by place ID, like notes.

create table if not exists public.user_business_contacts (
  user_id uuid not null references auth.users (id) on delete cascade,
  place_id text not null check (place_id ~ '^[A-Za-z0-9_-]+$' and char_length(place_id) between 10 and 300),
  owner_name text check (owner_name is null or char_length(owner_name) between 1 and 120),
  email text check (email is null or (char_length(email) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  updated_at timestamptz not null default now(),
  primary key (user_id, place_id),
  check (owner_name is not null or email is not null)
);

alter table public.user_business_contacts enable row level security;

drop policy if exists "own rows" on public.user_business_contacts;
create policy "own rows" on public.user_business_contacts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
