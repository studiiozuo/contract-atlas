-- Bathtub CEOs — Funding Command Center.
-- Same document-table convention as 0001 (id, data jsonb, timestamps). Fields the system filters on
-- are generated columns; deduplication and send-once guarantees are enforced by unique indexes, so
-- they hold even if two workers race.

do $$
declare t text;
begin
  foreach t in array array[
    'funding_leads','investor_contacts','funding_deals','funding_communications',
    'closing_tasks','funding_transactions','funding_sources'
  ] loop
    execute format($f$
      create table if not exists public.%I (
        id text primary key,
        data jsonb not null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
      alter table public.%I enable row level security;
    $f$, t, t);
  end loop;
end $$;

-- Funding leads: one row per organization (normalized domain or name).
alter table public.funding_leads
  add column if not exists dedupe_key text generated always as (data->>'dedupeKey') stored,
  add column if not exists status text generated always as (data->>'status') stored,
  add column if not exists category text generated always as (data->>'category') stored,
  add column if not exists funding_type text generated always as (data->>'fundingType') stored,
  add column if not exists score int generated always as (((data->'qualification')->>'total')::int) stored;
create unique index if not exists funding_leads_dedupe_uq on public.funding_leads (dedupe_key);
create index if not exists funding_leads_status_idx on public.funding_leads (status, score desc);

-- Investor contacts: one row per email / profile.
alter table public.investor_contacts
  add column if not exists dedupe_key text generated always as (data->>'dedupeKey') stored,
  add column if not exists lead_id text generated always as (data->>'leadId') stored;
create unique index if not exists investor_contacts_dedupe_uq on public.investor_contacts (dedupe_key);
create index if not exists investor_contacts_lead_idx on public.investor_contacts (lead_id);

-- Deals: one active deal per lead.
alter table public.funding_deals
  add column if not exists lead_id text generated always as (data->>'leadId') stored,
  add column if not exists stage text generated always as (data->>'stage') stored,
  add column if not exists archived text generated always as (data->>'archived') stored;
create unique index if not exists funding_deals_lead_uq on public.funding_deals (lead_id);

-- Committed / funded stages require evidence that the founder confirmed. Enforced in the database too.
create or replace function public.funding_deals_require_evidence() returns trigger language plpgsql as $$
begin
  if new.data->>'stage' in ('commitment_received','funded') then
    if coalesce((new.data->'commitmentEvidence'->>'confirmedByFounder')::boolean, false) is not true then
      raise exception 'Deal % cannot be committed without founder-confirmed evidence', new.id;
    end if;
  end if;
  if new.data->>'stage' = 'funded' then
    if coalesce((new.data->'fundedEvidence'->>'confirmedByFounder')::boolean, false) is not true then
      raise exception 'Deal % cannot be funded without founder-confirmed evidence of cleared funds', new.id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists funding_deals_evidence on public.funding_deals;
create trigger funding_deals_evidence before insert or update on public.funding_deals
  for each row execute function public.funding_deals_require_evidence();

-- Communications: the idempotency key makes every outreach step send-once across retries/resumes.
alter table public.funding_communications
  add column if not exists idempotency_key text generated always as (data->>'idempotencyKey') stored,
  add column if not exists lead_id text generated always as (data->>'leadId') stored,
  add column if not exists comm_status text generated always as (data->>'status') stored,
  add column if not exists gmail_message_id text generated always as (data->>'gmailMessageId') stored;
create unique index if not exists funding_comms_idem_uq on public.funding_communications (idempotency_key);
create unique index if not exists funding_comms_gmail_uq on public.funding_communications (gmail_message_id) where gmail_message_id is not null;
create index if not exists funding_comms_lead_idx on public.funding_communications (lead_id, created_at desc);

alter table public.closing_tasks
  add column if not exists dedupe_key text generated always as (data->>'dedupeKey') stored,
  add column if not exists deal_id text generated always as (data->>'dealId') stored;
create unique index if not exists closing_tasks_dedupe_uq on public.closing_tasks (dedupe_key);

-- Transactions: commitments and receipts are separate rows, each tagged with its capital class
-- (equity / debt / commercial_revenue / sponsorship / grant) so revenue is never counted as equity.
alter table public.funding_transactions
  add column if not exists deal_id text generated always as (data->>'dealId') stored,
  add column if not exists kind text generated always as (data->>'kind') stored,
  add column if not exists capital_class text generated always as (data->>'capitalClass') stored,
  add column if not exists amount numeric generated always as ((data->>'amount')::numeric) stored;
create index if not exists funding_tx_deal_idx on public.funding_transactions (deal_id, kind);
alter table public.funding_transactions drop constraint if exists funding_tx_evidence_chk;
alter table public.funding_transactions add constraint funding_tx_evidence_chk
  check ((data->'evidence'->>'confirmedByFounder')::boolean is true and (data->>'amount')::numeric > 0);

alter table public.funding_sources
  add column if not exists dedupe_key text generated always as (data->>'dedupeKey') stored;
create unique index if not exists funding_sources_dedupe_uq on public.funding_sources (dedupe_key);

-- Append-only audit trail (table exists from 0001): block updates and deletes.
create or replace function public.audit_log_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end $$;
drop trigger if exists audit_log_no_change on public.audit_log;
create trigger audit_log_no_change before update or delete on public.audit_log
  for each row execute function public.audit_log_append_only();
