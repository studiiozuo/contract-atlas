# Development tracker — Studio Command Center

Last updated: 2026-12-15

## Completed
- **App skeleton.** Next.js 16 (App Router, `proxy.ts` auth gate), TypeScript, Tailwind v4, Recharts. Mobile-first white/slate shell with a sidebar, a phone drawer and a bottom tab bar.
- **Storage.**
  - A single `Store` interface with two drivers: Supabase PostgreSQL and a local JSON driver for development and demo mode.
  - 32 tables (the 27 required plus supporting tables). The SQL migration is generated from `tables.ts`.
  - RLS is enabled on every table (service-role access only).
  - A unique domain constraint and normalized-domain deduplication.
- **The 15 agents.** Registry, queue, retries, per-agent and global monthly budgets (default $100/month), daily run limits, pause/resume/stop/configure, run logs, errors and an activity feed.
- **Daily workflow (14 steps).** Targets are 100 discovered, 25 qualified, 10 concepts, 10 outreach drafts and 5 follow-ups. Recurring scheduled runs stay off until the operator approves them.
- **Lead scoring.** 100-point model with the 7 components, tiers (Elite, Immediate, High, Qualified, Nurture, Low) and a per-component explanation.
- **Creative, portfolio and proposals.**
  - Creative Strategy writes 3 concepts per prospect.
  - Portfolio matching covers 10 categories and separates demonstration work from commissioned work.
  - Proposals come in 5 packages (PILOT $300 → ENTERPRISE $10,000+) and show cost and margin. They need operator review and export to PDF.
- **Outreach.**
  - Writes 3 versions per prospect.
  - Compliance checks: physical address, unsubscribe link, no deceptive subject, a contact published by the company itself, not suppressed, not demo.
  - Human approval before sending. Sending goes through Resend with RFC 8058 one-click unsubscribe.
  - A suppression list.
  - Outreach halts automatically when a prospect responds, declines or unsubscribes, or is moved to closed lost.
- **CRM and revenue.** 15-stage pipeline with history, follow-ups, contracts, payments, production projects, expenses and revenue analytics.
- **Natural-language search campaigns.** Claude structured parsing, with a rule-based fallback.
- **Integrations, each degrading gracefully when its key is missing.** Brave Search REST, Claude (structured outputs, web search tool), website fetcher (SSRF-guarded, robots.txt aware), YouTube Data API, Resend, Supabase Realtime broadcast.
- **Security.**
  - Signed session cookie and production enforcement of `AUTH_SECRET`.
  - zod validation on every route, plus rate limiting.
  - Audit and activity log.
  - Untrusted-content fencing against prompt injection.
  - Provenance labels on every fact: verified, ai_interpretation, estimate, unverified, demo.
  - "Offering target ≠ funds raised" handling.
  - Data deletion: a company delete cascades to its records.
- **Dashboard.** All 17 pages, a radar map colored by score with filters, a lead profile with 12 actions, and a live refresh (polling plus optional Supabase broadcast).
- **Demo mode.** Clearly labeled. Excluded from metrics once real data exists. Never contactable.
- **Docs.** README, CLAUDE.md, AGENTS.md, DATABASE.md, DEPLOYMENT.md, API.md, `.env.example` and `.mcp.json`.

## Pending / next
- Gmail API sending adapter. Resend is implemented. Gmail would need OAuth consent setup.
- Per-user accounts. Today there is a single operator password. Supabase Auth would be needed for a multi-seat team.
- LinkedIn and Instagram data. Not scraped, by design, because of platform terms. Profile URLs are recorded only when found on the company's own site or entered by the operator.
- Inbound email/reply webhook (Resend inbound) to log replies automatically. Today replies are logged by hand, and logging one halts outreach.
- Playwright-based rendering for JavaScript-only websites. The fetcher handles server-rendered HTML.
- End-to-end tests (Playwright) in CI. Only a manual smoke run has been done so far (see below).

## Blockers (needs the operator)
- **Credentials.** All are listed in `.env.example`.
  - Required for production: `APP_PASSWORD`, `AUTH_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `APP_URL`.
  - Needed for live discovery and AI: `BRAVE_API_KEY` and/or `ANTHROPIC_API_KEY`.
  - Optional: `RESEND_API_KEY` plus a verified sender domain (and set the postal address in Settings); `YOUTUBE_API_KEY`; `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for realtime.
- **MCP servers.** The Supabase and GitHub MCP servers could not be reached from the build session (proxy restrictions), so they were not exercised. The app uses direct API adapters, so it does not depend on them at runtime.
- **Approvals.** Recurring scheduled workflows and any paid plan upgrades need the operator's approval in the Agents page.

## Test results (2026-12-15)
- `npm run typecheck`: pass.
- `npm test` (vitest): 5 files, 32 tests, all pass. Coverage:
  - scoring tiers and components
  - domain normalization
  - campaign parsing
  - outreach compliance
  - cron matching
  - SSRF and untrusted-content handling
  - pricing and margins
  - portfolio matching
  - signal classification
- `npm run build`: pass. All routes are dynamic.
- **Manual smoke test** on a production build with the local store:
  - Login works.
  - Demo load works.
  - All 17 pages, the lead profile and the proposal page return 200.
  - The report download and PDF export work.
  - Rescore, concepts, match and outreach actions work. Refresh is correctly refused on demo data.
  - A scoring agent run completes.
  - The cron tick works with its secret and returns 401 without it.
  - Phone (iPhone 14) and desktop screenshots showed no console errors.
