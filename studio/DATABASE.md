# Database

PostgreSQL on Supabase (`supabase/migrations/0001_init.sql`), or a local JSON file for development
(`.data/studio.json`). Both drivers implement the `Store` interface in `src/lib/db/index.ts`.

## Design
Every table has:
- `id text primary key`
- promoted columns for relations, filters and indexes (e.g. `company_id`, `status`, `score`)
- `data jsonb` — the full record; its shape is the TypeScript type in `src/lib/types.ts`
- `created_at`, `updated_at`

Child tables reference `companies(id) on delete cascade`; `payments` and `production_projects` also
reference `contracts(id)`. Deleting a company deletes everything about it (data-deletion requests).
`companies.domain` is unique — the normalized registrable domain is the deduplication key
(`src/lib/domain.ts`, e.g. `https://www.shop.acme.co.uk/x` → `acme.co.uk`).

The migration is generated from `src/lib/db/tables.ts`; keep them in sync.

## Tables
Required: companies, contacts, industries, funding_events, buying_signals, website_audits,
social_media_audits, competitor_reports, research_sources, lead_scores, creative_concepts,
portfolio_projects, proposals, outreach_messages, communication_history, follow_ups, sales_pipeline,
contracts, payments, production_projects, agent_tasks, agent_runs, agent_errors, api_usage,
operating_expenses, suppression_list, system_settings.

Supporting: agent_configs, campaigns, search_cache, activity_log, reports.

## Lead record fields
Company: name, website, domain, industry, country/state/city, description (+ provenance), verified size
(+ source), social links, stage, score, tier, estimated value, recurring potential, recommended package,
animation opportunity (+ provenance), portfolio matches, buying intent, next action, research confidence,
last verified, discovered at/by, campaign, sources, per-agent `checkedAt`, notes, `demo`.
Related tables hold decision-makers, funding, signals, audits, score breakdown, concepts, proposals,
outreach and history.

## Security
- RLS is enabled on every table with **no** policies for `anon`/`authenticated`: the public anon key can't
  read or write data. The app uses the service-role key from server code only.
- Realtime uses Broadcast (a "something changed" ping), not table subscriptions, so no row data is
  exposed to browsers.
- Storage bucket `portfolio` is public-read (thumbnails/videos for proposals); uploads go through the
  authenticated `/api/upload` route only.

## Setup
1. Create a Supabase project.
2. Run `supabase/migrations/0001_init.sql` in the SQL editor (or `supabase db push`).
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (and optionally the `NEXT_PUBLIC_*` pair).

## Provenance values
`verified` (from a cited source) · `ai_interpretation` · `estimate` · `unverified` · `demo`.
