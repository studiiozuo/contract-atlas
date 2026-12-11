# PixelSpun Workforce — Build progress

_Last updated: 2026-12-11. "Done" means implemented **and** covered by an automated test or verified in a running
browser session; anything else is listed as partial or remaining._

## Current phase

Phases 1–5 implemented as a functional MVP; **Phase 6 (production readiness) in progress** — automated tests pass,
deployment documented; live third-party credentials (xAI, Stripe, Supabase, Redis) have not been exercised from
this build environment (see Integration limitations).

## Completed features

| Area | Status | Evidence |
|---|---|---|
| Repository integration (PixelSpun beside Contract Atlas, existing app untouched) | Done | Atlas tests still pass; `/feed` etc. unchanged |
| 20 agents, 6 departments, 8 core enabled, individual system prompts with non-negotiable guardrails, tool registry, permissions, budgets, timeouts, retries, supervisors | Done | `tests/pw-engine.test.ts` roster |
| Env-isolated persistence (demo/live) — local JSON + Supabase driver | Done | flow test: live store untouched by demo |
| Postgres migration: 40 `pw_*` tables, env-composite PK/FKs, indexes, RLS, realtime, append-only ledgers, atomic job claim | Done | `tests/pw-migration.test.ts` executes it on PGlite |
| Durable queue: idempotency keys, leases, crash recovery, backoff, dead-letter, BullMQ dispatch, Railway worker | Done (Redis path untested) | flow test: re-claim after lease expiry; worker smoke-run |
| Grok adapter (Chat Completions), cost pricing, timeout, retryable errors, secret redaction | Done (mock transport) | flow test with mocked fetch |
| Spending controls: $5/day cap, per-task limit, per-agent token budget, overage approval | Done | engine tests |
| Operating modes (Observation / Supervised default / Authorized) and external-action policy | Done | engine tests |
| Emergency stop, department and agent pause (pause defers, never burns retries) | Done | engine + flow + e2e tests |
| RBAC permission map on every command; rank never grants permissions | Done (single session role) | engine tests |
| Prompt-injection screening, untrusted delimiters, secret redaction | Done | engine tests |
| Opportunity scoring (30/25/20/15/10), compliance as a hard gate, profit/fee/API estimates | Done | engine tests + e2e |
| 16-step production engine: requirements, client AI authorization, estimate, plan, subtasks, assignment, execution, deliverables, automated QA + QA agent, revisions, compile, docs, delivery approval, reconciliation, XP | Done | flow test (demo end-to-end) |
| Approval Center workflows and side effects (proposal, contract, client authorization, delivery, API overage, agent activation, permission change, prompt deployment, client message, enable live) | Done | flow + e2e tests |
| Upwork 12-stage pipeline with approval gates; Connects expenses | Done | engine tests |
| XP ledger (immutable, once per verified event), promotions (tasks + quality + no unresolved violations), badges, HQ levels from verified net revenue, hiring slots | Done | engine + flow tests |
| Finance: revenue classes kept separate, net operating profit, period reports, exact-sum attribution, labelled simulator | Done | engine tests |
| Stripe checkout + signature-verified webhook; quote fallback without Stripe | Done (no live Stripe call) | e2e: quote path, never fake payment |
| Customer portal with token isolation, messages, revision requests | Done | e2e |
| Demonstration environment driving the real engine with labelled simulated output | Done | flow tests + browser |
| UI: workforce shell, realtime SSE, notifications, celebrations, CEO Command Center | Done | browser screenshots |

_The page-level table below is completed after UI integration._

## Remaining tasks

- Multi-user authentication with Supabase Auth (roles exist in the policy layer; the deployment currently has one
  password-gated operator session whose role is set by `PW_SESSION_ROLE`).
- Exercise the Supabase driver, BullMQ/Redis dispatch, Stripe and xAI against real accounts (adapters are written
  and unit-tested with mocks/PGlite only).
- Higgsfield / MCP: policy-checked gateway interface exists (`src/lib/pw/mcp.ts`); no transport is wired.
- Upwork official API ingestion (requires an approved developer application); Fiverr has no assumed API.
- Email notifications: implemented as an n8n webhook fan-out; no built-in email provider.
- Read models load whole collections; add server-side filtering/pagination before data grows large.
- File uploads are stored inline (≤3 × 1 MB); move to Supabase Storage for production.

## Known issues

- The local JSON driver serialises writes within one process; running the dev server and `pw:worker` against the
  same `.data` directory can race. Use Supabase when running more than one process.
- The SSE stream polls the store every 2.5 s per open tab; with Supabase, Realtime channels would be cheaper.

## Integration limitations

| Integration | Status |
|---|---|
| xAI Grok | Adapter written against `https://api.x.ai/v1/chat/completions`; this build environment could not reach `api.x.ai` or `docs.x.ai`, so model id and prices are env-configurable and **must be verified** (`XAI_MODEL`, `XAI_PRICE_*`). |
| Fiverr | Manual import + approval only. No login automation, scraping, messaging, CAPTCHA handling or review activity. |
| Upwork | Manual import + approval; operator submits approved proposals and marks them Submitted. |
| Stripe | Checkout + webhook implemented; not exercised against Stripe from this environment. |
| Supabase / Redis | Drivers implemented; schema validated on PGlite; not exercised against hosted services here. |
| Higgsfield / MCP / n8n | Interfaces/adapters with documented fallbacks. |

## Test results

_Filled in at the end of the build._
