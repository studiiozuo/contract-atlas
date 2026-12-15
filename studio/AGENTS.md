# Agents

Fifteen agents are defined in `src/lib/agents/registry.ts` and executed by `src/lib/agents/runner.ts`.
Each has its own tasks, monthly budget, daily run limit, batch size, optional schedule, run logs, error log
and KPIs, and can be started, paused, resumed, stopped and configured from **Agent Operations**.

| # | Agent | Does | Needs | Better with |
|---|---|---|---|---|
| 1 | Chief Intelligence Officer | Runs the daily workflow, executive report | — | Claude |
| 2 | Global Lead Discovery | Finds companies in public search results; dedups by normalized domain | search | — |
| 3 | Funding Intelligence | Funding rounds, offerings (kept separate), launches, hiring, with sources | search | Claude |
| 4 | Website Intelligence | Reads home + up to 3 about/team/contact pages (robots.txt respected); opportunity report | — | Claude |
| 5 | Social Media Intelligence | Records profiles; YouTube metrics via the official API only | — | YouTube key |
| 6 | Buying Intent | Public requests for animation/video work; confirmed vs speculative | search | Claude |
| 7 | Decision-Maker Intelligence | Names/titles from company pages; emails only if published there | — | Claude |
| 8 | Competitor Intelligence | Competitors, formats, gaps, differentiation (URLs only from search results) | Claude | search |
| 9 | Lead Scoring | 100-point deterministic model with evidence and missing-info lists | — | — |
| 10 | Creative Strategy | Three concepts per high-priority prospect | — | Claude |
| 11 | Portfolio Matching | Ranks portfolio samples per prospect | — | — |
| 12 | Proposal Generation | Priced proposal with cost/margin; always a draft for review | — | Claude |
| 13 | Outreach Intelligence | Three drafts (short / creative / executive) + compliance checks | — | Claude |
| 14 | CRM & Follow-up | Stage hygiene, due follow-ups, halts outreach on reply/decline/unsubscribe | — | — |
| 15 | Revenue & Performance | Conversion, revenue, cost and ROI analysis with recommendations | — | — |

"search" = `BRAVE_API_KEY`, or Claude web search as a fallback when only `ANTHROPIC_API_KEY` is set.

## Daily workflow (`src/lib/agents/workflow.ts`)
Discover → (dedup) → website analysis → social audit → funding → buying intent → decision-makers → score →
creative concepts → portfolio match → proposals → outreach drafts → CRM → executive report. Steps run as
queued tasks; each step is enqueued when the previous one finishes. Targets (100 / 25 / 10 / 10 / 5 by
default) are goals, not guarantees.

The workflow can always be run on demand. It runs on its schedule **only after the operator clicks
"Approve recurring schedule"**; the approval can be revoked at any time.

## Queue, retries, caching, costs
- Tasks live in `agent_tasks`; `drainQueue` claims due tasks, retries failures with exponential backoff up
  to `maxAttempts`, recovers stuck tasks and prunes old rows.
- Every paid call goes through `assertBudget` (monthly budget, daily paid-call limit, per-agent budget) and
  is recorded in `api_usage`. Over-budget work is recorded as "skipped", not failed.
- Search results are cached (`search_cache`, default 72 h); each company records when each agent last
  researched it (`checkedAt`) so it is not re-researched within `researchRefreshDays`.
