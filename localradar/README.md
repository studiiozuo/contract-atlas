# LOCALRADAR

LOCALRADAR is a local business intelligence dashboard. You pick an area on a map and the business categories you care about, and it scans the area with the official **Google Places API (New)**. Six on-screen AI "agents" then organise the results, flag businesses with no listed website, and score each one as a lead. You can save leads into a manual sales pipeline.

![LOCALRADAR desktop: demo scan around Chino, CA](docs/screenshots/desktop-scan.png)

> **Runs with zero setup.** If no API keys are present, the app starts in **Demo mode**, which uses clearly labeled *synthetic* businesses (`example.com` sites, `555` phone numbers). Demo data is never mixed with live Google data.

---

## 1. Run it on your Mac (5 minutes)

You need **Node.js 20.9 or newer**. To check, run `node -v` in Terminal. If you don't have it, install the LTS version from <https://nodejs.org>.

```bash
cd contract-atlas/localradar      # the app lives in this subfolder
npm install                       # one-time: installs dependencies
cp .env.example .env.local        # optional: where your keys go
npm run dev                       # start the app
```

Then open **<http://localhost:3000>**.

The app opens in Demo mode. Press **Start scan** and watch the agents work. Click any pin or card to see the business intel panel.

To use real data, follow **[docs/API_SETUP.md](docs/API_SETUP.md)**. You'll put your keys in `.env.local`, restart `npm run dev`, then go to Settings → General → Data mode → **Live**.

| What you add | What it unlocks |
|---|---|
| `GOOGLE_PLACES_API_KEY` (server) | Real business scans, details, hours, photos, ZIP/address lookup |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (browser) | Real Google map with streets and satellite. Without it, a built-in schematic map is used. |
| `ant auth login` *or* `ANTHROPIC_API_KEY` | Claude understands free-form COMMANDER instructions. Without it, a rule-based parser is used. |
| Supabase URL + keys | Sign-in, and sync of your saved places, notes, contacts and campaigns across devices |

---

## 2. How to use it

1. **Location:** type a city or ZIP, use **Use my current location** (the browser asks permission first), or click the map → **Set search centre here**.
2. **Radius:** choose 1, 3, 5, 10, 15, 25 or 30 miles. You can also drag the handle on the radar ring.
3. **Categories:** pick quick groups or presets, or search the library of about 40 categories. Categories marked *text* have no official Google place type, so they use a scoped text search (labeled as such). You can also add your own keywords.
4. **Start scan.** The button shows how many paid requests the scan will make before you press it.
   - Scans that would go over your budget, or over your per-scan request cap, stop and ask for approval first.
   - The radar sweep only spins while real requests are in flight.
5. **Refine:** rating, reviews, website, phone, status, open now, distance and priority filters run **locally**. They make no API calls.
6. **COMMANDER bar** (⌘K): type plain English, for example *"Find roofers within 10 miles of Ontario"* or *"show only the ones without a website"*.
   - COMMANDER always shows what it understood, and waits for approval before any paid search.
   - Pure filter instructions apply instantly and cost nothing.
7. **Intel panel:** click a card or pin.
   - Details are loaded only now, on demand, to save cost.
   - Each result shows the **phone, owner and email** side by side. Google Places does not provide owner names or emails, so on live results these read "Owner not listed" / "No email listed" until *you* add them (**Add owner & email** in the detail panel; marked "you" on the card). Demo records carry synthetic owners and `example.com` emails.
   - From here you can: save, add notes, set pipeline stage, assign a campaign, mark contacted, run an independent website check, or ask ANALYST for research.
8. **PixelSpun mode:** shows a transparent 0–100 lead score. Every point has a written reason, and unknown data never counts against a business.

   | Score | Tier |
   |---|---|
   | 80+ | High |
   | 60–79 | Medium |
   | 40–59 | Research |
   | under 40 | Low |

9. **Pipeline** (`P`): an 8-stage board. All outreach is manual. LOCALRADAR never calls, emails or messages anyone.

**Shortcuts:** `⌘K` command · `/` filter · `S` scan · `J/K` next/prev · `Enter` open · `F` fullscreen · `M` satellite · `C` recenter · `[` `]` panels · `A` agents · `P` pipeline · `,` settings · `?` help.

### The agents

| Agent | Colour | Real job in the app |
|---|---|---|
| COMMANDER | white | Interprets instructions, plans scans, asks for approval, summarises |
| SCOUT | green | Runs the Google searches across the radius (tiled), with backoff on rate limits |
| ATLAS | blue | De-duplicates, categorises, measures distance |
| HUNTER | amber | Finds listings with no website or weak web signals |
| ANALYST | purple | Lazy-loads details, runs website checks, writes research notes |
| ARCHIVIST | cyan | Logs tasks and enforces note retention. When signed in, saves the audit trail to Supabase. |

Every workstation animation (searching, analyzing, waiting for approval, rate limited, completed, failed) is driven by the real runtime state of that agent.

### What LOCALRADAR will and won't claim

- **Coverage is limited.** Google returns at most 20 places per request.
  - Large radii are split into 7 or 19 sub-areas, depending on your per-scan request cap.
  - Results are still **a sample, not a census**, and the app says so after every scan.
- **"No website listed"** means Google has no website on file. It does **not** mean the business has no website. Only the independent website check reports what it actually found.
- **No invented data.** The app never fills in missing phones, emails, websites or owner names. Owner and email on live results come only from what you type in yourself.
- **Google content isn't stored permanently.** Only place IDs plus *your own* notes and stages are saved (in your browser, and in Supabase if you sign in). Business names and details are re-fetched when needed.

---

## 3. Costs and the budget guard

Settings → **Budget** shows requests and estimated spend by day and by SKU.

- **Budgets:** you can set daily and monthly budgets (default **$25/month**, $5/day), a max number of requests per scan (default 6), and throttling.
- **Built-in savings:** repeat searches within 10 minutes are de-duplicated and served from cache. Field masks are kept minimal, and details are loaded only on demand.
- **Over-budget requests:** the server refuses any paid request that would exceed your budget, unless you approve it. Your approval travels with the request as a short-lived signed token.
- **Estimates are not billing limits.** The guard uses list prices and ignores Google's free monthly allowance, so it errs high.
- **Also set real limits in Google Cloud:** quotas and a budget alert. See [docs/API_SETUP.md §4](docs/API_SETUP.md#4-protect-yourself-quotas--budget-alerts).
- **Nothing runs unattended.** There are no background or scheduled scans. Every scan starts from a click or an approved COMMANDER plan.

Rough cost per scan (live, contact fields):

| Scan | Requests | Estimate |
|---|---|---|
| 3 categories, 1–3 mi | 3 | ≈ $0.11 |
| 3 categories, 10 mi (7 tiles, cap raised to 21) | 21 | ≈ $0.74 |
| Open one business's details | 1 | ≈ $0.02 |

---

## 4. Commands

```bash
npm run dev          # development server on http://localhost:3000
npm run typecheck    # TypeScript
npm run lint         # ESLint
npm run build        # production build
npm run test:e2e     # Playwright end-to-end tests (starts the dev server if needed)
npm run mcp:places   # run the Google Places MCP server on stdio
```

The first time you run tests on your Mac, also run `npx playwright install chromium`.

---

## 5. MCP (Model Context Protocol)

`.mcp.json` configures **development** MCP servers for Claude Code and other MCP clients. They are separate from the production web app, which never uses them.

| Server | What it is | Auth |
|---|---|---|
| `localradar-places` | This repo's own server (`mcp/google-places/server.ts`) with 8 tools (listed below) | `GOOGLE_PLACES_API_KEY` in your shell |
| `playwright` | Official `@playwright/mcp`, for driving a browser | none |
| `supabase` | Supabase's hosted MCP (`mcp.supabase.com`), read-only, scoped to `SUPABASE_PROJECT_REF` | OAuth sign-in on first use |
| `github` | GitHub's hosted MCP (`api.githubcopilot.com/mcp/`) | `GITHUB_PERSONAL_ACCESS_TOKEN` |

The 8 tools in `localradar-places`:
- `search_nearby_businesses`
- `search_businesses_by_text`
- `get_business_details`
- `get_supported_place_types`
- `geocode_location`
- `get_place_photos`
- `check_website_availability`
- `get_business_hours`

The Supabase and GitHub servers are **not connected** until you authenticate them. Nothing in the app assumes they are.

The Places MCP server stops after `LOCALRADAR_MCP_MAX_CALLS` paid calls per session (default 50) and reports the estimated cost of every call.

---

## 6. Deploy to Vercel

1. Push this repo to GitHub, then on vercel.com choose **Add New → Project** and import it.
2. Set **Root Directory** to `localradar`. The framework is detected as Next.js, and `vercel.json` sets the install and build commands.
3. Add the environment variables from `.env.example` under Project → Settings → Environment Variables.
   - On Vercel use `ANTHROPIC_API_KEY`; `ant auth login` only works on your own machine.
   - Set `APPROVAL_SECRET` to a random value (`openssl rand -hex 32`).
4. Add your Vercel URL (`https://<app>.vercel.app/*`) to the browser Maps key's **website restrictions**.
5. **Strongly recommended:** configure Supabase and run the migration. Once Supabase is configured, every paid API route requires a signed-in user, so strangers can't spend your Google credit.
   - Also, without Supabase the usage ledger on Vercel lives only in memory (per serverless instance), so the budget guard is weaker.

---

## 7. Project layout

```
localradar/
├─ src/app/                 Next.js App Router (page + /api route handlers — all keys stay server-side)
├─ src/components/          UI: map, filters, results, intel panel, agent HQ, dialogs (shadcn-style primitives in ui/)
├─ src/lib/places/core.ts   Google Places API (New) client — shared by API routes and the MCP server
├─ src/lib/agents/          Client orchestrator: the six agents' real workflow + state
├─ src/lib/server/          Budget guard, usage ledger, approvals, caller checks
├─ src/lib/commander/       Rule parser + Claude structured-output schema
├─ src/lib/scoring.ts       PixelSpun score (transparent, additive)
├─ mcp/google-places/       Custom MCP server (stdio)
├─ supabase/migrations/     SQL schema with row-level security
├─ tests/                   Playwright end-to-end tests (desktop, tablet, mobile)
└─ docs/API_SETUP.md        Step-by-step key setup
```

## 8. Security notes

- **Keys:** private keys (`GOOGLE_PLACES_API_KEY`, `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) are only read on the server. `.env.local` is git-ignored. Only the browser Maps key is public, and it must be restricted by HTTP referrer and to the Maps JavaScript API.
- **Paid routes:** these require a same-origin request, plus a signed-in user when Supabase is configured. All inputs are validated with zod.
- **Website checks:** these block private, loopback and link-local addresses (including on redirects) and cap the download size. Only yes/no signals are kept; page text is never sent to Claude.
- **Claude calls:** Claude receives only structured facts. Business-supplied text is treated as untrusted data, never as instructions.
- **Photos:** photos are fetched through the server, so the key is never exposed. Google attribution is shown with maps, photos and data.
