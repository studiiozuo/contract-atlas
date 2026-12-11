# Architecture

```
 iPhone / MacBook (PWA)                         ┌──────────────── video-service (FastAPI) ───────────────┐
 ┌───────────────────────┐  HTTPS (cookie)      │ /probe /analyze /transcribe* /render /inspect          │
 │ Next.js 16 app        │──────────────────────▶ FFmpeg 6 · libass captions · loudnorm · blur/face crop │
 │  pages (RSC + client) │                      │ OpenCV (face, optional) · faster-whisper (optional*)   │
 │  /api/** route handlers│◀── X-Video-Token ───└──────────────▲──────────────────────────────────────────┘
 │  src/lib (domain)     │                                     │ shared MEDIA_ROOT volume (org/<orgId>/…)
 └───────┬───────────────┘                                     │
         │ pg (service role)                      ┌────────────┴───────────┐
 ┌───────▼──────────────────┐   POST /api/cron/tick │ worker (scripts/worker.mjs) │
 │ Supabase Postgres + RLS  │◀────────────────────  │ stateless loop, bearer CRON_SECRET │
 │ 34 tables, append-only   │                       └────────────────────────┘
 │ ledgers, signed approvals│     Claude API (optional, budget-gated, $0 default)
 └──────────────────────────┘
```

## Components

| Component | Tech | Responsibility |
|---|---|---|
| Web app | Next.js 16 (App Router), React 19, Tailwind v4, Recharts, Framer Motion, PixiJS 8, lucide | Dashboard PWA plus all API routes. Server components read through `src/lib`; client components call `/api/**`. |
| Domain layer | TypeScript `src/lib` | Store, queue, handlers, engines, pipeline, budgets, approvals, integrations |
| Store | `pg` (Postgres/Supabase) or local JSON | One `Store` interface, two drivers. Every tenant call takes `orgId`; immutable tables refuse update/delete in both drivers (and via SQL triggers). |
| Queue worker | `scripts/worker.mjs` → `/api/cron/tick` | Drives `tick()` for orgs with queued work and schedules daily jobs. |
| Video service | Python 3.12, FastAPI, FFmpeg, OpenCV | Probe, scene/silence analysis, transcription (when installed), 9:16 rendering with captions, technical QA. |
| Auth | Signed session cookie; Supabase Auth when configured, else scrypt | Membership and role are re-checked on every request. |

## Durable task queue (`src/lib/orchestrator/queue.ts`)

`agent_tasks` is the queue; Postgres is the durable store. Each task records the task fields from the spec: type, agent, parent, dependencies, priority, status, input/output, error, retry count and max, run_after, deadline, cost ceiling and actual cost, approval link, idempotency key, lease, and timestamps.

- **Idempotent enqueue** via `(org_id, idempotency_key)` unique.
- **Dependencies:** a task waits in `waiting_dependencies` until its dependencies succeed. If a dependency fails, it is cancelled.
- **Leases:** running tasks hold `lease_expires_at`. Expired leases (crashed worker) are re-queued.
- **Retries:** exponential backoff from `TASK_BACKOFF_BASE_MS`, then **dead_letter**. `NonRetryableError` goes straight to dead-letter. Dead-letter tasks can be retried or cancelled from the UI.
- **Limits and controls:**
  - Per-org concurrency is `budget_limits.concurrent_jobs`. Ticks are bounded, and deadlines are enforced.
  - **Pause:** agent pause and workforce pause. Resume continues where it left off.
  - **Emergency stop:** processing and publishing task types don't start, and publish registration is refused.
- **Blocked:** handlers return `blocked` with a human-actionable reason instead of faking output (e.g. transcription without whisper).
- **Waiting approval:** handlers can return `waiting_approval` tied to an `approval_requests` row.
- **Audit:** every state change emits `agent_events`, and user actions write `audit_logs`.
- **No indefinite runs:** each tick runs a bounded number of tasks. Each task has a lease, a deadline and a retry cap, and spend is checked before every paid call.

## Pipeline (task chain)

| Stage | Task(s) | Agent | Output |
|---|---|---|---|
| Import | `campaign.parse_terms` → `campaign.qualify` + `campaign.compliance` | Rex, Penny, Lex | parsed rules, a qualification **prediction**, compliance pass/review/fail (+ approval for review) |
| Activate | user action | — | refused unless qualified and compliance passes, or a signed human review exists |
| Source | `source.probe` → `source.transcribe` → `clip.analyze` | Iris, Vee | probe metadata, transcript (whisper or uploaded), scored candidates with verbatim excerpts |
| Clip | `clip.style` → `clip.render` → `clip.inspect` | Hue, Cut, Qin | styled project, 1080×1920 MP4 + thumbnail, quality review; pass → `clip_publication` approval |
| Approve | user decision | human | HMAC signature over the payload hash (render sha256 + caption + hashtags) |
| Distribute | `distribution.prepare` | Dax | manual publishing job per permitted platform (caption, instructions) |
| Publish | user registers URL | human | `published_posts`; refused without a valid signature for the current render |
| Rewards | submission + metrics + status (user), `rewards.reconcile` | Ruby | `campaign_submissions`, `reward_transactions` (not cash), `payouts` (cash) |
| Optimize | `growth.analyze`, `ceo.daily_report`, `campaign.verify_freshness` | Nova, Ada, Rex | recommendations, daily report, pauses noncompliant or negative-net campaigns, expires campaigns |

Autonomy modes (`settings.autonomy_mode`):

- **A, manual:** every step needs user action; agents only analyze.
- **B, semi-autonomous:** the top 2 candidates scoring at least `viral_auto_render_min` per source are auto-projected and rendered (into QA and approval).
- **C, autopilot:** up to 8 such candidates per source, within the daily render limit.

In **all** modes, publishing, paid spend, unclear rights and payouts need a human.

## Money model

| Bucket | Source | Counts as revenue? |
|---|---|---|
| Estimated | `reward_transactions.kind = estimated/submitted` (from recorded eligible views × rate, capped) | **No:** labelled prediction |
| Approved (pending) | `campaign_submissions.status = approved` without payout | No: shown as "pending approved" |
| Rejected | `reward_transactions.kind = rejected` | No |
| **Received** | `payouts` (append-only; reversals are negative rows) | **Yes:** the only revenue, and the only milestone driver |
| Expenses | `expenses` (append-only; local FFmpeg compute is an estimate at the configured $/min, default $0) | subtracted for net |

## Data model

The 34 tables are in `supabase/migrations/0001_schema.sql` (RLS in `0002_rls.sql`), mirrored by `src/lib/db/schema.ts`:

- **Tenancy and users:** organizations, users, organization_members
- **Agents:** agents, agent_memories, agent_permissions, agent_tasks, agent_events, agent_achievements, office_upgrades
- **Campaigns and sources:** campaigns, campaign_rules, campaign_sources, source_assets, transcriptions, transcript_segments
- **Clips:** clip_candidates, clip_projects, render_jobs, rendered_clips, quality_reviews, approval_requests
- **Distribution:** social_accounts, publishing_jobs, published_posts, campaign_submissions, view_metrics
- **Money and limits:** reward_transactions, payouts, expenses, budget_limits
- **Platform:** integration_connections, audit_logs, notifications

## Real-time

The Command Center polls `/api/events?since=` every 5s while visible, and notifications every 30s. Supabase Realtime can replace polling later. It isn't wired yet because the app's Postgres access is server-side only (no browser Supabase client or anon key exposure).
