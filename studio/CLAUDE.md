# CLAUDE.md — Studio Command Center (`studio/`)

Standalone Next.js 16 app (App Router, `src/proxy.ts` instead of middleware, async `params`/`searchParams`,
`after()` for post-response work). Read `node_modules/next/dist/docs/` before using unfamiliar Next APIs.

## Layout
- `src/lib/types.ts` — domain types (schema of record for each row's `data` document)
- `src/lib/db/` — `Store` interface with local-JSON and Supabase drivers; `tables.ts` registry (also generates the SQL migration)
- `src/lib/agents/` — `registry.ts` (15 agents), `workflow.ts` (daily steps), `runner.ts` (queue, retries, budgets, status), `handlers/`
- `src/lib/engine/` — pure functions: scoring, matching, pricing, outreach compliance, campaign parser, geo, creative templates
- `src/lib/integrations/` — Brave search, Claude, website fetcher, YouTube, Resend, realtime broadcast
- `src/lib/security/untrusted.ts` — sanitising/fencing external content, SSRF checks
- `src/app/api/**` — route handlers (all input validated with zod; `handle()` maps errors)
- `src/app/**/page.tsx` — server-rendered pages; client components in `src/components/`

## Rules for changes
- Never hardcode keys; read `process.env` only in server code. Never add a send path that skips approval + `complianceChecks`.
- Never create contact emails that were not published by the company; never count `offering_target` as funds raised.
- External text goes through `cleanText`/`fence` before reaching a model; model output URLs must come from retrieved sources.
- Server components must not pass functions to client components (use serializable props such as `navigate="/x/{id}"`).
- Demo records (`demo: true`, `.example` domains) must stay excluded from real metrics and uncontactable.
- Keep `supabase/migrations` in sync with `src/lib/db/tables.ts` when adding tables or promoted columns.

## Checks
`npm run typecheck && npm test && npm run build`
