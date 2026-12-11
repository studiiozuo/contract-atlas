# PixelSpun Workforce — architecture

PixelSpun Workforce is a supervised digital-services company run by 20 specialised Grok agents. It lives in this
repository next to Contract Atlas and shares only the Next.js app, the password gate and the deployment.

| Surface | Path | Auth |
|---|---|---|
| Workforce console (16 sections) | `/workforce/*` | Operator password gate (`APP_PASSWORD`) + role permissions |
| PixelSpun.com storefront | `/store` | Public |
| Customer project portal | `/portal/[token]` | Unguessable per-order token |
| Command API | `POST /api/workforce/actions` | Gate + per-action permission |
| Realtime stream | `GET /api/workforce/stream` (SSE) | Gate |
| Stripe webhook | `POST /api/stripe/webhook` | Stripe signature |
| Queue drain | `GET /api/workforce/cron` | `Bearer CRON_SECRET` |

```
 Browser ──► Next.js (Vercel)                                   Railway
   │   /workforce pages (RSC) ── loadWorkspace() ─┐            npm run pw:worker
   │   /api/workforce/actions ── policy + RBAC ───┤             │  BullMQ Worker (REDIS_URL)
   │   /api/workforce/stream  (SSE snapshots)     │             │  + DB poll safety net
   ▼                                              ▼             ▼
 src/lib/pw ───────────────────────────────────────────────────────────────────────
   engine.ts    orchestrator (16 steps), executor, QA, approvals, reconciliation, XP
   policy.ts    modes, approval rules, spend caps, pause, RBAC, injection defense
   scoring.ts   radar score (30/25/20/15/10) + compliance GATE
   finance.ts   revenue classes, net profit, attribution, simulator
   progression  levels, XP rules, badges, HQ levels, hiring slots
   queue.ts     durable jobs (idempotency, leases, backoff) + BullMQ dispatch
   grok.ts      xAI Chat Completions adapter (+ demo-only simulated drafter)
   store.ts     env-isolated store: Supabase `pw_*` tables | local `.data/pixelspun-<env>.json`
```

## Demo vs live isolation

Every record belongs to an environment. Locally, demo and live are separate files. In Postgres every table's
primary key **and every foreign key** includes `env`, so a live row physically cannot reference demo data
(tested in `tests/pw-migration.test.ts`). The demo store is the only one that can be reset. Live is reachable
only after **ENABLE LIVE WORKFORCE** passes every readiness check and an operator approval.

In the demo environment, agents produce **simulated** output (no Grok call, $0) stamped `SIMULATED`, and every
event, deliverable and API-usage record carries `simulated: true`. In live, a missing key is an error — the system
never falls back to simulation.

## Production engine

1. Confirmed order (approved contract or paid storefront order) → project.
2. Requirements extracted (blocked if none).
3. Client authorization for AI-assisted work verified — otherwise a `client_authorization` approval.
4. Cost estimate (blueprint weights) and fee estimate.
5–7. Plan from the service blueprint, subtasks with dependencies, assignment by skill → lightest workload →
   department fallback; a capacity gap is reported, never silently ignored.
8. Runnable tasks (dependencies approved) are queued; workers lease jobs.
9. Each output is stored as an intermediate deliverable (content hash for duplicate detection).
10. Automated checks (substance, requirement coverage, fabrication patterns, placeholders, duplicates, code/citations)
    + the QA agent's JSON review → score.
11. Failure → revision with QA notes and a lesson in the agent's memory, an improvement recommendation, XP penalty;
    after max revisions the task is rejected and the project escalated.
12–14. All tasks approved → final deliverable compiled, client documentation generated, `final_delivery` approval.
15. Payment reconciled only from a confirmed payment with a reference (Stripe webhook or manual reconciliation).
16. XP for verified events (client acceptance, on-time, profitable), once each (idempotency key, unique index).

Agents are isolated per task: the prompt contains only that project's requirements and the approved outputs of
its own dependencies. Client text is wrapped in `<untrusted>` blocks and screened for injection patterns;
model output is scanned for secrets before storage.

## Queue durability

`jobs` is the source of truth: `idempotencyKey` (unique among active jobs), `attempts/maxAttempts`, `leaseUntil`,
exponential backoff and dead-lettering. A worker that crashes leaves a lease that expires; the next claim resumes
the job (`pw_claim_job` uses `FOR UPDATE SKIP LOCKED`). Task execution is itself idempotent: an approved or
awaiting-QA task is never executed again. With `REDIS_URL`, enqueue also adds a BullMQ job (jobId = idempotency
key) so the Railway worker wakes immediately.

## Controls

- Modes: **Observation** (research/planning only, no external actions), **Supervised** (default; internal work runs,
  every external action needs approval), **Authorized automation** (only operator-enabled `marketplace:action` scopes
  on an integration that supports them; purchases, over-cap API spend, permission changes, agent activation,
  confidential access and contract acceptance are always human).
- Spend: $5/day API cap by default (max $100), per-agent per-task cost limit, per-agent daily token budget,
  `api_overage` approval raises the cap for one day and resumes blocked tasks.
- Pause: emergency stop (global), department, agent.
- Rank never grants permissions or spending authority; agents cannot rewrite their tools, permissions or budgets;
  prompt revisions that drop or weaken the guardrails are rejected before evaluation.
- Credentials: environment variables, or AES-256-GCM encrypted in `integrations` (never returned to the browser).

## Data model

`supabase/migrations/0002_pixelspun.sql` creates the 36 requested tables plus `orders`, `notifications`, `jobs`
and `system_settings` as `pw_<name>`, each `(env, id)`-keyed with `data jsonb` and projected FK/index columns,
deferrable composite foreign keys, append-only triggers on XP/audit/revenue ledgers, RLS (members read; server
writes with the service role) and realtime publication of events, approvals, notifications, tasks and projects.
