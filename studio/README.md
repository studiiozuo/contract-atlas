# Studio Command Center — AI lead generation for an animation studio

A browser-based, phone-friendly client-acquisition system for an AI-powered animation studio (2D anime,
3D cartoon, corporate storytelling, branded series, music videos, explainers, educational and episodic
content). Fifteen agents find companies, research them, score them on a 100-point model, write creative
concepts, priced proposals and compliant outreach — and **nothing goes out without your approval**.

> This app lives in `studio/` and is independent of the Contract Atlas app at the repository root.

## What it does

| Area | Page |
|---|---|
| KPIs, charts, spend, recommendations, live activity | Executive Command Center `/` |
| World map of leads (color by score), filters, natural-language search campaigns, manual add | Global Lead Radar `/radar` |
| Every company + full intelligence profile with 12 actions | Company Intelligence `/companies`, `/companies/[id]` |
| Funding rounds vs. offering targets (never counted as raised) | Funding Intelligence `/funding` |
| Social profiles; metrics only via official APIs | Social Media Intelligence `/social` |
| Confirmed vs. speculative requests for animation/video | Buying Intent Monitor `/intent` |
| Decision-makers from company-published pages; emails never guessed | Decision-Maker Database `/contacts` |
| 100-point model with evidence per criterion | Lead Scoring Center `/scoring` |
| Three campaign concepts per prospect | Creative Campaign Laboratory `/creative` |
| Samples by category, uploads, demo vs. commissioned | Portfolio Library `/portfolio` |
| Editable priced proposals, cost & margin, PDF, operator approval | Proposal Generator `/proposals` |
| 3 drafts per prospect, compliance checks, approve / send / mark sent, suppression list | Outreach Approval Center `/outreach` |
| 15-stage Kanban, follow-ups, weighted forecast | CRM Sales Pipeline `/pipeline` |
| Contracts, payments, production, expenses, CAC, recommendations | Revenue Analytics `/revenue` |
| 15 agent cards, controls, queue, run logs, errors, budgets, workflow approval | Agent Operations Center `/agents` |
| Browse / search / export / delete any table | Database Explorer `/database` |
| Identity, budgets, packages, targets, integrations, demo mode | Settings `/settings` |

## Quick start (local, no credentials needed)

```bash
cd studio
npm install
cp .env.example .env.local      # leave values empty for a first look
npm run dev                     # http://localhost:3000
```
Open **Settings → Demonstration mode → Load demo data** to explore every screen with 18 clearly-labelled
fictional companies (reserved `.example` domains; they can never be researched or contacted).

Without `APP_PASSWORD` the dev server is open; production refuses to serve until `APP_PASSWORD` and
`AUTH_SECRET` are set.

## Credentials

| Variable | Needed for | Without it |
|---|---|---|
| `APP_PASSWORD`, `AUTH_SECRET` | Sign-in (required in production) | Production returns 503 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Durable PostgreSQL storage | Local JSON file (lost on serverless redeploys) |
| `BRAVE_API_KEY` | Discovery, funding and intent search | Falls back to Claude web search if `ANTHROPIC_API_KEY` is set; otherwise those agents are Offline |
| `ANTHROPIC_API_KEY` | AI website analysis, people extraction, concepts, proposals, outreach writing, competitor reports | Rule-based / template versions run; Competitor agent Offline |
| `CRON_SECRET` | Scheduled worker endpoint | Scheduler can't run (manual runs still work) |
| `YOUTUBE_API_KEY` | YouTube channel stats | Social profiles stored as links only |
| `RESEND_API_KEY`, `APP_URL` | Sending approved emails from the app | Copy, send from your mailbox, click "Mark as sent" |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Instant realtime refresh | 15-second polling |

The Settings page shows which are configured (never their values).

## Commands

```bash
npm run dev        # development server
npm run build      # production build
npm start          # serve the build
npm run typecheck  # TypeScript
npm test           # Vitest unit tests
npm run worker     # interval scheduler for non-Vercel hosts (needs APP_URL + CRON_SECRET)
```

## Guardrails (built in, not optional)

- No outbound message is sent without operator approval and a passing compliance check
  (suppression list, verified reference, published business email, truthful subject, postal address,
  sender identity, unsubscribe link, no guarantees, no placeholders, not demo data).
- Replies, declines and unsubscribes stop all scheduled outreach and follow-ups for that company.
- Proposals stay drafts until the operator approves them.
- The recurring daily workflow runs only after explicit approval; paid calls stop at the monthly
  budget, the daily paid-call limit and per-agent budgets.
- All external content is untrusted: stripped, length-capped, flagged for injection and fenced before it
  reaches a model. Server-side fetches block private/internal addresses and respect robots.txt.
- Every fact carries a provenance label: Verified, AI interpretation, Estimate, Unverified or DEMO.
  Missing information scores zero and is shown as missing.

More: [DEPLOYMENT.md](DEPLOYMENT.md) · [DATABASE.md](DATABASE.md) · [API.md](API.md) · [AGENTS.md](AGENTS.md) · [TRACKER.md](TRACKER.md)
