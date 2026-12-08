# Architecture

```
Browser (Next.js App Router, React Server Components + client islands)
   │
   ├── Pages (src/app/*)  ── read via src/lib/services.ts ──┐
   └── Route handlers (src/app/api/*)                        │
                                                             ▼
                      ┌──────────────── src/lib ────────────────────────┐
                      │ engine/   scoring.ts  financial.ts eligibility.ts│  deterministic, unit-tested
                      │ sources/  sam.ts  usaspending.ts  restricted.ts  │  typed adapters + rate limiter
                      │ ai/       claude.ts (Anthropic SDK)              │  structured outputs, web search
                      │ agents/   registry → runner → handlers/*         │  18 agents, job queue, budgets
                      │ db/       local JSON  |  Supabase Postgres       │  same Store interface
                      └──────────────────────────────────────────────────┘
                                         ▲
             Vercel Cron / scripts/worker.mjs ── GET /api/cron/tick (Bearer CRON_SECRET)
```

## Data

Every collection is a document table (`id`, `data jsonb`, timestamps) — see `supabase/migrations/0001_init.sql`. Generated columns index the fields the app filters on. `document_chunks` holds pgvector embeddings for retrieval over uploaded solicitation documents. RLS is enabled with no public policies: only the server (service-role key) reads or writes.

Locally, with no Supabase env vars, the same interface is backed by `.data/db.json`.

## Scoring (src/lib/engine/scoring.ts)

Nine weighted categories summing to 100 (weights editable per scoring profile), tiers S/A/B/C/D/F, plus hard gates that cap the result regardless of points. Each component returns its points and a plain-language reason, so every score is explainable. A separate *confidence* value reflects how much of the input is known vs. assumed; sample data is capped at low confidence.

## Financial model (src/lib/engine/financial.ts)

Monthly cash-flow simulation from cost/price, supplier deposit and payment terms, buyer payment terms, financing cost on exposure, and pursuit cost. Outputs peak working capital, break-even month, cash-conversion cycle, expected value (contribution × P(award) − pursuit cost) and capital efficiency, under base / conservative / aggressive scenarios. Value ceilings (IDIQ, BPA) are haircut because they aren't committed spend.

## Agents

`registry.ts` defines the 18 agents (division, tasks, default schedule, budget). `runner.ts` checks enabled/paused state and budgets, records an `agent_run`, executes the handler and stores findings / approvals. Jobs are retried with backoff. Agents that are idle show as idle — there is no simulated activity.

AI calls go through `ai/claude.ts`:
- `structured()` — `messages.parse` with a Zod schema, adaptive effort, server-side fallback models.
- `webResearch()` — the web search server tool; items are kept only if their URL appears in the tool's results, and quoted citations must match source text.
- Every system prompt carries the guardrails (no fabrication, no submission, restricted-content exclusion).
- Token usage is priced and recorded on each run for cost monitoring.

## MCP: development vs runtime

`.mcp.json` is for building this repo with Claude Code — GitHub, Supabase (read-only), Context7, Playwright, filesystem. Variables like `${GITHUB_PERSONAL_ACCESS_TOKEN}` and `${SUPABASE_PROJECT_REF}` are expanded from your shell environment; nothing secret is committed.

The deployed app does **not** use MCP. It talks to data sources through the adapters in `src/lib/sources`, which are rate-limited per host (`RATE_LIMIT_<HOST>`) and screened for restricted content before anything reaches the model.

## Adding a data source

1. Write an adapter in `src/lib/sources/` that returns `Opportunity` objects with the correct `verificationClass` and `sourceUrl`.
2. Call `take("<host>")` before each request.
3. Add a scout handler in `src/lib/agents/handlers/` and register the agent/task in `registry.ts`.
4. Respect the source's terms of service and authentication — don't scrape behind logins.
