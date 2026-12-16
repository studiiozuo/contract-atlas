# Studio Prospector

Lead-prospecting system for an animation studio. It finds businesses that need animation,
researches them, scores their fit, drafts personalized outreach for **your approval**, and
tracks everything in a dashboard.

> Status: **all six phases done**: database, MCP server, agents and CLI, dashboard, approval and sending, polish.
> Before real use, fill in your studio details: see [First real run](#first-real-run).

## Layout

```
studio-prospector/
├─ apps/dashboard        Next.js 15 dashboard, shadcn/ui, Playwright e2e tests
├─ packages/db           Prisma 7 schema, client, seed, shared zod types
├─ packages/mcp-prospect Custom stdio MCP server
├─ packages/agents       Claude Agent SDK agents + CLI orchestrator
└─ packages/sender       Send queue, inbox reader, unsubscribe page
```

## Setup

Requires Node ≥ 20.19 and pnpm 10.

```bash
cd studio-prospector
cp .env.example .env          # keys can wait: the dashboard and seed data work without them
pnpm bootstrap                # install, generate Prisma client, create SQLite DB, seed
pnpm dev                      # dashboard on http://localhost:3000
```

Other commands:

| Command | What it does |
|---|---|
| `pnpm db:seed` | Wipe and re-seed the dev database |
| `pnpm db:reset` | Drop all tables, recreate from schema, seed |
| `pnpm db:studio` | Browse the data in Prisma Studio |
| `pnpm test` | Run all package tests (no network, no API calls) |
| `pnpm e2e` | Browser tests of the dashboard against a throwaway database |
| `pnpm typecheck` | Typecheck every package |

The SQLite file lives at `packages/db/dev.db`. A relative `DATABASE_URL` is always resolved
against `packages/db`, so the dashboard, agents and MCP server share one database.

## First real run

1. **Settings** page: studio name, sender name and email, postal address, portfolio URL, the ideal
   customer, your services and price range, tone, score threshold (default 60), daily cap (default 30),
   follow-up days (default 4 and 9) and send hours.
2. **`.env`**: `ANTHROPIC_API_KEY`, `GOOGLE_PLACES_API_KEY` (finding businesses), `HUNTER_API_KEY`
   (optional, finding emails), and the mail settings under [Sending](#sending-packagessender).
3. Clear out the sample data: `pnpm db:seed` gives you the demo; for an empty start delete the
   sample leads on the Leads page (select all → Delete). Settings and suppressions stay.
4. **Run pipeline** on the Overview with a small limit (5) and a low cost cap, read the drafts in the
   Approval queue, approve the ones you'd send yourself, then **Start sending**.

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
| `Settings` | single row: studio name, portfolio, sender identity and postal address, ICP, offer, tone, daily send cap (30), min score (60), follow-up days ([4, 9]), send spacing, send hours |
| `Suppression` | emails and domains never to contact, with the reason (unsubscribe/bounce/manual) |
| `SenderState` | the send worker's lock, heartbeat, next send time, inbox position and last error |
| `InboundMail` | replies, bounces and unsubscribes matched to an email you sent, with a short snippet of a reply |

JSON column shapes are defined as zod schemas in `packages/db/src/types.ts`.

**Moving to Postgres:** set `provider = "postgresql"` in `packages/db/prisma/schema.prisma`,
point `DATABASE_URL` at Postgres, and swap the SQLite adapter in `packages/db/src/client.ts`
for `@prisma/adapter-pg`. Enums and Json columns already work on both.

## Seed data

10 fictional companies on the reserved `.example` TLD (nothing real can be emailed), spread
across every status, with research, scores, draft/approved/sent messages, timeline events,
agent runs (including one failure), and two suppression entries. Settings are seeded with the
studio (Bathtub CEOs) and offer (12-episode drama series for social media stories, about 90 seconds an episode, $3,000 per season
with website and merch management). The portfolio URL, sender name and email, and postal
address are placeholders until you set them on the Settings page (or edit
`packages/db/src/seed.ts` and re-seed); sending is refused until they're real.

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
pnpm test     # 110 tests: db, MCP server, agents
```

The MCP tests create a throwaway SQLite file in your temp folder (your dev database is never touched)
and fake every HTTP response, so they need no API keys or network. They cover zod validation for every
tool, AgentRun logging, dedupe, suppression, the score threshold, draft rules, robots.txt, the ToS
blocklist, private-address blocking, redirects, Places/Hunter parsing, and a real stdio round trip.

## Agents (`packages/agents`)

Four agents built on the Claude Agent SDK. Each has its own system prompt and talks to the world only
through the `prospect` MCP server: built-in tools (Bash, file access, web fetch) are switched off, every
prospect tool outside its list is hidden, and anything else is denied without prompting. Your
`~/.claude` settings, hooks and CLAUDE.md files are not loaded.

| Agent | Tools | Job |
|---|---|---|
| **Scout** | get_settings, search_businesses, upsert_company, check_suppression | Turns the ICP and location into 3–6 Places queries, skips poor fits, saves up to `--limit` new companies (deduplicated by domain). |
| **Researcher** | get_lead, fetch_website, save_research | Reads the homepage and up to 4 more pages (6 max), records video use and quality, triggers and pain points. |
| **Scorer** | get_lead, get_settings, find_email, upsert_contact, check_suppression | Finds a contact via Hunter if needed, then reports *evidence*: industry fit, current video, budget signals, triggers. |
| **Copywriter** | get_lead, get_settings, check_suppression, create_message_draft | Writes the initial email (≤ 90-word pitch, one concrete animation idea, portfolio link) and two follow-ups, all as drafts. |

**Scores are computed by code, not by the model.** The Scorer returns evidence; `computeScore` in
`packages/db/src/scoring.ts` turns it into points, so equal evidence always gets the same score:

| Part | Max | Points |
|---|---|---|
| Industry fit | 25 | core ICP industry 25 · adjacent 14 · outside 3 |
| No or weak video | 25 | none 25 · amateur 20 · dated 15 · polished live action 8 · already animated 2 |
| Budget signals | 20 | 5 per distinct signal with evidence (funding, 50+ staff, several locations, marketing team, paid ads…); capped at 4 for very small businesses |
| Recent triggers | 20 | launch, funding or rebrand 10 · hiring marketers or expansion 7 · other 3; older than ~6 months counts a third; one per type |
| Contact found | 10 | email ≥ 80% confidence 10 · ≥ 50% 7 · unknown confidence 6 · lower 4 · none 0 |

Below the minimum score in Settings (default 60), a lead becomes `disqualified` with the reason recorded.

### Running the pipeline

```bash
pnpm agents run --icp "B2B SaaS companies with a complex product" --location "Austin, TX" --limit 25
pnpm agents continue                    # push existing new/researched/qualified leads further
pnpm agents continue --id <companyId>   # just one lead
pnpm agents rerun <agentRunId>          # re-run a past run (see the Agent runs log)
pnpm agents --help
```

The Orchestrator runs the Scout once, then takes each lead through Research → Score → Copy, three
leads at a time (`--concurrency`). Failed agent calls are retried with backoff (`--retries`, default 2);
a lead that still fails is recorded and the run moves on. Every agent, and every MCP tool call it
makes, is logged to `AgentRun` under the run, with tokens, cost and errors. Ctrl-C stops after the calls in flight.

**Cost cap.** `--cap` (or `RUN_COST_CAP_USD`, default $2) limits what one run spends on Claude. Each
agent call gets a slice of the remaining budget as its SDK `maxBudgetUsd`, and no new call starts once
too little is left; leads not reached are reported as skipped. The SDK checks its budget between model
turns, so a call can overshoot its slice by part of a turn: treat the cap as a close limit, not an exact one.
Google Places and Hunter bill you separately and are not counted.

**Model.** `claude-opus-5-5` by default. Set `PROSPECT_MODEL` in `.env`, or pass `--model`, to use another.

**Credentials.** Set `ANTHROPIC_API_KEY` in `.env`. Without it, the Agent SDK falls back to whatever
Claude credentials it finds on the machine (for example your Claude Code login), and usage is billed there.

**Never sends.** The agents can only create drafts. Re-running an agent for a lead that was already
contacted is refused, and re-running the Copywriter replaces only unapproved drafts.

### Tests

The agents' tests replace the SDK's `query()` with a fake that plays each agent by calling the real MCP
tools against a throwaway database. They cover the tool allowlists, AgentRun logging, the whole pipeline,
dedupe, `--limit`, retries and backoff, no retry on budget stops, the cost cap, the concurrency limit,
continue and rerun, and the score formula. No API calls are made.

## Dashboard (`apps/dashboard`)

```bash
pnpm dev                      # http://localhost:3000 (dev mode)
# or, faster pages:
pnpm --filter @sp/dashboard build && pnpm --filter @sp/dashboard start
```

> **Local only.** The dashboard has no login. Run it on your own machine and don't expose the port.
> Anyone who can reach it can start paid agent runs and edit your leads.

| Page | What's there |
|---|---|
| Overview | KPI tiles, the funnel, leads found per week (chart or table view), counts by status, **Run pipeline** |
| Leads | Search, filter by status / industry / minimum score, sort any column. Bulk: set status, research-score-draft, suppress, delete |
| Lead detail | Company, contacts (bounced and suppressed ones marked; **Add contact**), replies from the inbox, research, score breakdown against your threshold, the email thread with placeholders marked, timeline of events and agent runs |
| Pipeline | Kanban by status. Drag a card (or use space + arrow keys) to change its status; each move is logged on the lead's timeline |
| Approval queue | Review each draft as written or as the recipient will see it; edit, approve, reject, approve all for a lead. The approved queue with what's ready, waiting or blocked and why. Start / stop the sender |
| Agent runs | Pipeline runs, agent calls and MCP tool calls with tokens, cost and errors; filter by agent and status; drill into steps, input and output; **Re-run** |
| Settings | Studio and sender details, ICP, offer, tone, threshold, send cap, follow-up days, send spacing, send hours; the suppression list; which API keys are set |

**Run pipeline and Re-run** start `pnpm agents ...` as a background process, so a run keeps going if you
close the tab. Its output goes to `.runs/<time>-<command>.log`; progress shows under Agent runs. The
dashboard refuses to start a run when `ANTHROPIC_API_KEY` isn't in `.env` (so a run is never billed to
some other credential on the machine), when the scout would need `GOOGLE_PLACES_API_KEY` and it's
missing, or while another pipeline run is in progress. A run still marked running after two hours is
shown as stale and no longer blocks new ones.

**Suppression list.** Adding an address or domain also withdraws any unsent drafts to it. Entries with
the reason *unsubscribe* or *complaint* can't be removed from the dashboard, so opt-outs are honoured.
"Suppress" on a lead adds its domain and disqualifies it. "Delete" erases the lead and everything
stored about it (for erasure requests); agent run logs keep only its id.

**After a bounce.** The address is suppressed and the lead goes back to *qualified*. Add another
business address under Contacts on the lead page, then **Research, score & draft**: the copywriter
writes three new drafts for the new contact (only for that contact, and only once). Personal mailboxes
and suppressed addresses are refused.

Light and dark mode follow your system setting.

### Browser tests

```bash
pnpm e2e    # first time on a new machine: pnpm --filter @sp/dashboard exec playwright install chromium
```

Starts its own dev server on port 3210 against a freshly seeded temp database (never `dev.db`), with
every API key and mail setting blanked, so nothing can start an agent or send an email. Covers: every
page renders without console errors, draft editing with live validation, approve and back to draft,
adding a contact (personal mailbox refused), reply snippets, send hours validation and display, the
suppression list, and Run pipeline refusing without an API key.

## Sending (`packages/sender`)

Nothing is sent unless you approved it in the dashboard. The sender only reads `approved` emails, checks
everything again right before each send, and stops at the first sign of trouble.

### Set up

1. **Settings** in the dashboard: real studio name, sender name, sender email, postal address and
   portfolio URL. The sender refuses to start while any of them still holds a placeholder.
2. **`.env`**: a way to send and an inbox to read.
   - SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, plus `IMAP_HOST` for the inbox
     (it logs in with the SMTP account unless you set `IMAP_USER` / `IMAP_PASS`).
   - Gmail: `MAIL_TRANSPORT=gmail` with `GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`,
     `GMAIL_REFRESH_TOKEN`. The same OAuth credentials send mail and read the inbox over IMAP.
3. Check it:
   ```bash
   pnpm sender status       # what's missing, today's count, the queue
   pnpm sender test-email   # one test email to your own sender address
   pnpm sender preview      # the next emails exactly as they'd go out (sends nothing)
   ```
4. Start it from the Approval queue (**Start sending**) or with `pnpm sender run`. It keeps running
   until you stop it. `pnpm sender run --once` does a single pass, for use from cron.

### What it does

| Rule | How |
|---|---|
| Only approved email | It reads `approved` rows only. Editing an approved email puts it back to draft |
| Daily cap | No more than *Daily send cap* emails per calendar day (Settings, default 30), counted from midnight in the send-hours time zone |
| Send hours | Only on the chosen days and hours (seeded as Mon–Fri 09:00–17:00 in the server's time zone; Settings → Sending). Outside them approved emails wait, and the Approval queue shows when the window opens. Untick *Only send during set hours* to allow any time |
| Random spacing | A random gap between *Min* and *Max gap between sends* after each send (default 90–420 s) |
| Suppression check | The address, its domain and the company's domain are checked right before every send |
| Follow-ups | Follow-up 1 after *Follow-up 1 after* days (default 4), follow-up 2 after day 9, counted from the first email, sent in the same thread, and only while the lead is *contacted* with no reply |
| Replies | The inbox is read every 5 minutes. A reply marks the lead *replied* and withdraws its unsent follow-ups. Out-of-office replies don't stop follow-ups |
| Unsubscribes | A reply asking to unsubscribe, or an email with the subject "unsubscribe", suppresses the address, withdraws everything unsent and marks the lead *lost*. So does the unsubscribe page |
| Bounces | A rejected recipient or a bounce report marks the email *bounced*, suppresses the address, withdraws its follow-ups, and puts the lead back to *qualified* so you can add another contact (see the Dashboard section). Delay notices are ignored |
| Inbox down | If the inbox hasn't been read successfully for an hour, sending pauses, so opt-outs are never missed |
| No double sends | Each email is claimed before sending. If a send fails partway and might have gone out, it's flagged *Check needed* and never retried until you choose **It was sent** or **Retry** |
| Bad login | A failed SMTP or Gmail login stops the sender instead of retrying |

Emails are plain text: no HTML, no tracking pixels, no rewritten links. Each carries `List-Unsubscribe`
headers, so mail apps show their own unsubscribe button. The sender's own reading of the inbox is
read-only; it never moves, flags or deletes mail. Only mail that matches an email you sent is stored,
and only a short snippet of a reply.

### Unsubscribe links

`{{unsubscribeUrl}}` becomes one of two things:

- **Default:** a `mailto:` link to your sender address with the subject "unsubscribe". The inbox reader
  handles it. Nothing to host.
- **One-click page:** set `PUBLIC_BASE_URL` and `UNSUBSCRIBE_SECRET`, run `pnpm sender serve` (port
  `UNSUBSCRIBE_PORT`, default 3001) and make it reachable at that URL, for example behind your website's
  reverse proxy. The page can only add an address to the suppression list; it shows no lead data, and
  links are signed so they can't be guessed. Opening the link shows a button; mail apps' one-click
  unsubscribe (RFC 8058) works directly. Never expose the dashboard itself.

### Compliance basics covered

- **Honest sender:** From is the sender name and email in Settings; subjects come from the drafts you approved.
- **Physical address:** the postal address is in every email; sending refuses without it.
- **Working opt-out:** every email has an unsubscribe link and the `List-Unsubscribe` header, and opt-outs
  are processed within minutes. Opt-outs can't be removed from the suppression list in the dashboard.
- **B2B only:** consumer mailbox domains (gmail.com, outlook.com, ...) are refused when drafting and approving.
- **Data minimisation and erasure:** only matched replies are stored, as short snippets. Deleting a lead erases it.

This is not legal advice; check the rules for the countries you email.

### Tests

`pnpm --filter @sp/sender test`. They use a throwaway database, a fake mail transport, raw sample emails
(replies, out-of-office, bounce reports, newsletters) and a local SMTP server, so the real nodemailer
path, 550 rejections and login failures are exercised. Nothing leaves the machine.
