# Studio Prospector

Lead-prospecting system for an animation studio. It finds businesses that need animation,
researches them, scores their fit, drafts personalized outreach for **your approval**, and
tracks everything in a dashboard.

> Status: **Phase 1 of 6**: monorepo, database schema and seed data.

## Layout

```
studio-prospector/
├─ apps/dashboard        Next.js 15 (App Router) + Tailwind   (Phase 4)
├─ packages/db           Prisma 7 schema, client, seed, shared zod types
├─ packages/mcp-prospect Custom stdio MCP server               (Phase 2)
└─ packages/agents       Claude Agent SDK agents + CLI        (Phase 3)
```

## Setup

Requires Node ≥ 20.19 and pnpm 10.

```bash
cd studio-prospector
cp .env.example .env          # fill in keys later; the defaults work for Phase 1
pnpm bootstrap                # install, generate Prisma client, create SQLite DB, seed
pnpm dev                      # dashboard on http://localhost:3000
```

Other commands:

| Command | What it does |
|---|---|
| `pnpm db:seed` | Wipe and re-seed the dev database |
| `pnpm db:reset` | Drop all tables, recreate from schema, seed |
| `pnpm db:studio` | Browse the data in Prisma Studio |
| `pnpm test` | Run all package tests |
| `pnpm typecheck` | Typecheck every package |

The SQLite file lives at `packages/db/dev.db`. A relative `DATABASE_URL` is always resolved
against `packages/db`, so the dashboard, agents and MCP server share one database.

## Data model

| Model | Purpose |
|---|---|
| `Company` | name, domain (unique, normalized, the dedupe key), industry, location, size, source, status (`new → researched → qualified → contacted → replied → won/lost`, or `disqualified`), statusReason |
| `Contact` | name, role, email, emailConfidence, isRoleAddress, linkedinUrl (stored only, never scraped) |
| `Research` | websiteSummary, hasVideoOnSite, videoEmbeds, videoQualityNotes, socialPresence, recentTriggers, painPoints |
| `Score` | total 0–100, breakdown JSON (industryFit 25, videoGap 25, budgetSignals 20, triggers 20, contactFound 10), reasoning |
| `Message` | type (`initial`/`followup1`/`followup2`), subject, body, status (`draft`/`approved`/`rejected`/`sent`/`bounced`/`replied`), scheduledAt, sentAt |
| `LeadEvent` | timeline entries for the lead detail page |
| `AgentRun` | agent, input, output, tokens, cost, status, error, timestamps; child runs link to their orchestrator run |
| `Settings` | single row: studio name, portfolio, sender identity and postal address, ICP, offer, tone, daily send cap (30), min score (60), follow-up days ([4, 9]), send spacing |
| `Suppression` | emails and domains never to contact, with the reason (unsubscribe/bounce/manual) |

JSON column shapes are defined as zod schemas in `packages/db/src/types.ts`.

**Moving to Postgres:** set `provider = "postgresql"` in `packages/db/prisma/schema.prisma`,
point `DATABASE_URL` at Postgres, and swap the SQLite adapter in `packages/db/src/client.ts`
for `@prisma/adapter-pg`. Enums and Json columns already work on both.

## Seed data

10 fictional companies on the reserved `.example` TLD (nothing real can be emailed), spread
across every status, with research, scores, draft/approved/sent messages, timeline events,
agent runs (including one failure), and two suppression entries. The studio name and
portfolio URL are placeholders (`[STUDIO NAME]`); set them on the Settings page once it exists,
or edit `packages/db/src/seed.ts` and re-seed.
