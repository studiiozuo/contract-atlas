# Studio Prospector

Lead-prospecting system for an animation studio. It finds businesses that need animation,
researches them, scores their fit, drafts personalized outreach for **your approval**, and
tracks everything in a dashboard.

> Status: **Phase 2 of 6**: database, seed data, and the MCP server with tests.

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

## MCP server (`packages/mcp-prospect`)

A stdio MCP server that gives the agents (and you, in Claude Code) these tools:

| Tool | What it does |
|---|---|
| `search_businesses(query, location, limit)` | Google Places text search. Drops closed businesses, ones without a website, and duplicate domains. Saves nothing. |
| `fetch_website(url)` | Fetches one public page. Checks robots.txt first, follows up to 5 redirects (re-checking each), refuses private/local addresses and sites whose terms forbid scraping (LinkedIn, Facebook, Instagram, X, TikTok, Glassdoor, Indeed, Crunchbase, ZoomInfo, Apollo). Returns title, description, clean text (max 15k chars), video embeds (YouTube, Vimeo, Wistia, `<video>`), social links and internal links worth reading next. |
| `find_email(domain, role)` | Hunter.io domain search, preferring an address that matches the role. Returns `{ email: null }` without `HUNTER_API_KEY`. Business domains only. |
| `upsert_company` | Creates or fills in a company, deduplicated by normalized domain. Suppressed domains are skipped. |
| `upsert_contact` | Creates or updates a contact. Refuses consumer mail (gmail.com etc.) and suppressed addresses. A LinkedIn URL is stored if given, never fetched. |
| `save_research` | Saves site summary, video findings, social presence, triggers and pain points. `new` → `researched`. |
| `save_score` | Saves a 0–100 score; the breakdown must add up (industryFit 25, videoGap 25, budgetSignals 20, triggers 20, contactFound 10). Below the minimum score in Settings → `disqualified` with the reason; otherwise `qualified`. Already-contacted leads keep their status. |
| `create_message_draft(companyId, contactId, type, subject, body)` | Saves an email as a **draft** only. Requires `{{senderName}}`, `{{postalAddress}}`, `{{unsubscribeUrl}}` (and `{{portfolioUrl}}` in the first email); pitch ≤ 90 words; refuses suppressed contacts; never overwrites an approved or sent message. |
| `get_lead(id)` / `list_leads(filters)` | Read one lead with everything attached / filter by status, industry, score range, search, contact; sort and paginate. |
| `get_settings()` | ICP, offer, tone, sender identity, thresholds. |
| `check_suppression({ email } or { domain })` | Is it on the suppression list? An email also checks its domain. |

Every input is validated with zod, and every call (including rejected ones) is logged to `AgentRun` as
`mcp:<tool>` with input, output, status and error. When an agent sets `PROSPECT_PARENT_RUN_ID`, its tool
calls nest under its own run. Nothing in this server sends email.

### Use it in Claude Code

The server reads API keys from `studio-prospector/.env`, so no `-e` flags are needed.

**Option A: project config (already included).** `studio-prospector/.mcp.json` registers the server as
`prospect`. Start Claude Code inside `studio-prospector/` and approve the server when asked.

**Option B: register it yourself** (any folder, your user scope):

```bash
claude mcp add prospect --scope user -- \
  pnpm --silent --dir /absolute/path/to/studio-prospector/packages/mcp-prospect exec tsx src/index.ts
claude mcp list            # should show: prospect ... ✓ Connected
```

Then ask things like *"Use prospect to list my qualified leads"* or *"Fetch https://example.com with
prospect and tell me whether they use video"*. Keep `--silent`: pnpm's banner on stdout would break the protocol.

To poke at the tools in a browser: `npx @modelcontextprotocol/inspector pnpm --silent --dir packages/mcp-prospect exec tsx src/index.ts`

### Tests

```bash
pnpm test     # 68 MCP tests + 15 db tests
```

The MCP tests create a throwaway SQLite file in your temp folder (your dev database is never touched)
and fake every HTTP response, so they need no API keys or network. They cover zod validation for every
tool, AgentRun logging, dedupe, suppression, the score threshold, draft rules, robots.txt, the ToS
blocklist, private-address blocking, redirects, Places/Hunter parsing, and a real stdio round trip.
