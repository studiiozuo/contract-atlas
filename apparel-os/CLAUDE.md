# CLAUDE.md — Graphic Tee AI

Guide for Claude Code sessions working on or operating this app. Read `AGENTS.md` first (this Next.js version differs from older releases: `proxy.ts` replaces middleware, `params`/`searchParams` are Promises, Tailwind v4 is loaded through `@tailwindcss/turbopack`).

## Layout
- `src/app/(app)/*` — command-center pages (signed-in shell). `src/app/(focus)/*` — full-screen preview/approval and phone review (also reachable with a secure token). `src/app/api/*` — JSON routes, all wrapped in `route()` from `src/lib/api.ts`.
- `src/lib/services/*` — business logic and task handlers. `src/lib/engine/*` — pure functions (unit-tested). `src/lib/agents/registry.ts` — the 12 agents (regenerate `agents/*.md` with `npx tsx scripts/gen-agent-docs.ts`).
- `src/lib/types.ts` — every document shape. Storage is document-per-row; add a collection in `db.ts` COLLECTIONS **and** a table in a new `supabase/migrations/*.sql`.

## Rules that must hold
- Never fabricate: no invented API endpoints, product IDs, URLs, sales, reviews or "successful" connections. Unavailable integrations are labelled *assisted*. Demo data only via `npm run seed:demo`, always `demo: true`.
- Approval needs explicit confirmation; opening any link never approves. Approval does not publish unless the owner enabled auto-publish. Changes after approval create a new version that needs re-approval; approved versions are immutable.
- Live publishing, listing fees and paid ads need explicit owner permission; the ads budget defaults to $0.
- Secrets stay server-side (env or encrypted vault). Never send them to the client or log them.
- Don't hard-code a Claude model ID: `runtimeModel()` uses `ANTHROPIC_MODEL` or the newest Opus model listed for the key.
- Mutations must write `audit()`; agent work must `emit()` job events with an entity link.

## Commands
`npm run dev` · `npm test` · `npm run typecheck` · `npm run build` · `npm run worker` · `cd services/imaging && python -m pytest -q`

## Operator workflows in Claude Code (MCP)
- **Higgsfield MCP** — generate lifestyle photos/videos or graphics for a design, then bring them in with *Import artwork* (new version → QC → approval) or *Import lifestyle media*. Quote the cost and get the user's go-ahead before spending credits.
- **WordPress MCP** — blog/SEO posts from approved marketing drafts; WooCommerce product publishing goes through the app.
- **Playwright MCP** — verify pages after changes (`npm run dev`, then browse http://localhost:3100).
- Never use browser automation to get around logins, CAPTCHAs or platform security.
