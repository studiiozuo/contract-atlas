# PixelSpun Workforce — Digital Labor. Real Results.

A supervised agentic workforce platform for PixelSpun.com: 20 specialised Grok agents discover permitted
freelance work, draft proposals, produce client deliverables, check quality and track verified revenue — with a
human approving every external action. It runs at **`/workforce`** (console), **`/store`** (public storefront) and
**`/portal/[token]`** (customer portal), alongside Contract Atlas below.

```bash
npm install && npm run dev        # http://localhost:3000/workforce → "Load demonstration data"
npm run pw:worker                 # optional persistent agent worker (Railway in production)
npm test && npm run test:e2e      # unit + flow + migration tests; Playwright end-to-end
```

- **Demo first.** The demonstration environment is isolated from live data and runs the real engine with clearly
  labelled simulated agent output. **ENABLE LIVE WORKFORCE** verifies credentials, database, access control,
  encryption, spend limits and operator approval before live operation.
- **Never fabricated.** Revenue = confirmed payments with a reference. Proposals use only your real qualifications
  and portfolio. Simulated work is labelled and never counted.
- **Supervised by default.** Proposals, contracts, client messages, deliveries, purchases, over-cap API spend,
  deployments, confidential access, permission changes and agent activation all go through the Approval Center.
  $5/day API cap, emergency stop, department and agent pause.

Docs: [architecture](docs/PIXELSPUN.md) · [deployment](docs/DEPLOYMENT.md) · [build progress](BUILD_PROGRESS.md) · [PixelSpun OS design system](docs/PIXELSPUN_OS.md) · [UI QA report](docs/PIXELSPUN_OS_QA.md)

---

# Contract Atlas — Discover. Analyze. Acquire.

Procurement intelligence for a single founder: find open contracts and subcontracting leads, check eligibility, model the money, and run a pipeline from discovery to collected revenue — with AI agents that do the reading and drafting, and a human who approves everything that leaves the building.

## What it does

| Area | Where |
|---|---|
| Command Center — KPIs, top opportunities, cash exposure, agent status | `/` |
| Opportunity Radar (filters, sort, saved searches, compare) + Federal / Defense / State / Municipal / Corporate views | `/radar`, `/federal`, … |
| Opportunity detail — score breakdown, gates, compliance matrix, financial model, documents, tasks, agent actions | `/opportunities/[id]` |
| 19-stage pipeline Kanban | `/pipeline` |
| Supplier Network — quotes, relationship graph | `/suppliers` |
| Proposal Studio — drafts, versions, export MD / DOCX / XLSX / print-to-PDF | `/proposals` |
| Agent Center — 18 agents, schedules, budgets, approvals queue, findings, optional HQ view | `/agents` |
| Award history & market intelligence (USAspending) | `/awards`, `/subcontracting` |
| Financial modeling — scenarios, cash flow, capital efficiency | `/financial` |
| Contract Operations — milestones, invoices, collected revenue | `/operations` |
| Daily executive report | `/reports` |
| Integrations — status, live connection tests, rate limits, AI cost | `/integrations` |
| Settings — company profiles, credentials, scoring weights, AI budget, sample data | `/settings` |

## Quick start (local)

```bash
npm install
cp .env.example .env.local     # fill in what you have; everything is optional locally
npm run dev                    # http://localhost:3000
```

With no keys at all the app runs on a local JSON store (`.data/db.json`). Go to **Settings → Load sample data** to explore with clearly-labelled fictional records, then fill in your real company profile.

Keys, in order of usefulness:

1. **`SAM_GOV_API_KEY`** — free from sam.gov (Account Details → Public API Key). Enables Federal & Defense Scouts, the only source the app marks *verified open*.
2. **`ANTHROPIC_API_KEY`** — from console.anthropic.com. Enables document extraction, eligibility review, drafting, and web research for state / municipal / corporate leads. Scoring and financial modeling are deterministic and work without it.
3. **Supabase** (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) — production database. Run `supabase/migrations/0001_init.sql` in the SQL editor first.
4. **`VOYAGE_API_KEY`** (optional) — embeddings for semantic search over uploaded documents.

Use **Integrations → Test** to verify each connection.

## Scheduled agents

`/api/cron/tick` enqueues agents whose cron schedule is due and drains the job queue. It requires `Authorization: Bearer $CRON_SECRET`.

- **Vercel:** `vercel.json` calls it once a day at 15:30 UTC, which works on the free Hobby plan. Each run looks back 24 hours (`CRON_WINDOW_MINUTES`, default 1440) and queues every agent whose schedule fell in that time, in schedule order, so nothing is missed and nothing runs twice. On Pro you can tick more often by changing the schedule; jobs left over from a run are picked up by the next one.
- **Anywhere else:** `CRON_SECRET=… APP_URL=https://your-app npm run worker`.

Agents can also be run on demand from Agent Center or an opportunity page. Each agent has a monthly budget, and there's a global cap in Settings.

## Deploy to Vercel

1. Push the repo, import it in Vercel.
2. Set env vars from `.env.example` — at minimum `APP_PASSWORD`, `AUTH_SECRET`, `CRON_SECRET`, Supabase, and the API keys you use. **Without Supabase, a serverless deployment has no durable storage.**
3. Deploy, sign in with `APP_PASSWORD`, open Integrations and test each connection.

## Development

```bash
npm run typecheck
npm test          # scoring, eligibility, financial, cron, restricted-content tests
npm run build
```

`.mcp.json` configures MCP servers for **developing** this repo in Claude Code (GitHub, Supabase read-only, Context7 docs, Playwright, filesystem). The running app does not use MCP. See `docs/ARCHITECTURE.md`.

## Ground rules the app enforces

- **Verification classes are never mixed.** *Verified open* (SAM.gov active notice), *supplier registration* (a portal exists — not a contract), *prospect lead*, *predicted* (renewal forecast from award history). KPIs and the radar label each.
- **USAspending is history**, used for pricing, competition and renewal forecasts — never as evidence a solicitation is open.
- **The score is a ranking heuristic**, not a win probability. Hard gates (closed, ineligible, missing verified qualification, beyond capacity, restricted content…) override it.
- **Credentials count only if marked verified** in your profile. Unverified ones show as gaps.
- **Pipeline value ≠ revenue.** Potential value, expected value, awarded value and collected cash are tracked separately; revenue is booked only when a payment is recorded.
- **Nothing is sent or submitted automatically.** Agents draft RFQs, clarification questions and proposals into the approvals queue. Submission is a manual step.
- **No fabrication.** Proposal drafts use only your profile and content library; gaps are marked `[NEEDS INPUT]`. Web-research results are kept only when their URL came back from the search tool.
- **Restricted material is excluded from AI.** Notices that look classified, ITAR/EAR-controlled, CUI, or weapons-development are flagged and skipped by every AI agent.
- **Sample data is labelled** everywhere and excluded from real metrics.

See `docs/SECURITY.md` for access control and data handling.
