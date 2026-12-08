-- Contract Atlas schema.
-- Application documents are stored as JSONB (the TypeScript types in src/lib/types.ts are the schema
-- of record); frequently-filtered fields are exposed as generated columns with indexes.
create extension if not exists vector;
create extension if not exists pg_trgm;

do $$
declare t text;
begin
  foreach t in array array[
    'company_profiles','scoring_profiles','opportunities','suppliers','agent_configs','agent_runs',
    'findings','approvals','proposals','contracts','awards','reports','jobs','saved_searches','settings','audit_log'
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

-- Generated columns for querying opportunities in SQL / dashboards.
alter table public.opportunities
  add column if not exists buyer_type text generated always as (data->>'buyerType') stored,
  add column if not exists verification_class text generated always as (data->>'verificationClass') stored,
  add column if not exists status text generated always as (data->>'status') stored,
  add column if not exists naics text generated always as (data->>'naics') stored,
  add column if not exists deadline text generated always as (data->>'deadline') stored,
  add column if not exists pipeline_stage text generated always as (data->>'pipelineStage') stored;
create index if not exists opportunities_class_idx on public.opportunities (verification_class, status);
create index if not exists opportunities_naics_idx on public.opportunities (naics);
create index if not exists opportunities_title_trgm on public.opportunities using gin ((data->>'title') gin_trgm_ops);

alter table public.jobs
  add column if not exists job_status text generated always as (data->>'status') stored,
  add column if not exists run_after text generated always as (data->>'runAfter') stored;
create index if not exists jobs_pending_idx on public.jobs (job_status, run_after);

alter table public.agent_runs
  add column if not exists agent_id text generated always as (data->>'agentId') stored;
create index if not exists agent_runs_agent_idx on public.agent_runs (agent_id, created_at desc);

-- Retrieval-augmented generation over public procurement documents.
-- Embedding dimension 1024 matches Voyage AI voyage-3.5 (Anthropic's recommended embeddings provider).
create table if not exists public.document_chunks (
  id bigserial primary key,
  opportunity_id text not null,
  document_id text not null,
  chunk_index int not null,
  section text,
  content text not null,
  embedding vector(1024),
  fts tsvector generated always as (to_tsvector('english', content)) stored,
  created_at timestamptz not null default now(),
  unique (document_id, chunk_index)
);
alter table public.document_chunks enable row level security;
create index if not exists document_chunks_fts on public.document_chunks using gin (fts);
create index if not exists document_chunks_embedding on public.document_chunks using hnsw (embedding vector_cosine_ops);

create or replace function public.match_document_chunks(
  query_embedding vector(1024), match_opportunity text, match_count int default 8
) returns table (document_id text, section text, content text, similarity float)
language sql stable as $$
  select document_id, section, content, 1 - (embedding <=> query_embedding) as similarity
  from public.document_chunks
  where opportunity_id = match_opportunity and embedding is not null
  order by embedding <=> query_embedding
  limit match_count;
$$;

-- Object storage bucket for public procurement documents (private bucket; served via signed URLs).
insert into storage.buckets (id, name, public) values ('procurement-docs', 'procurement-docs', false)
on conflict (id) do nothing;

-- RLS: the app server uses the service-role key (bypasses RLS). No anon policies are created,
-- so the public anon key cannot read or write any table.
