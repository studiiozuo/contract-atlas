# Public Domain IP Radar

A local, agentic platform that discovers public-domain stories, researches their copyright status, scores them as animation IP, and develops approved titles into vertical-video franchises: seasons of 15–20 episodes of 90 seconds at 9:16.

> **Not legal advice.** Every copyright result is automated research built from catalog evidence. It is an estimate with a stated confidence, never a legal opinion. Confirm with a qualified attorney before commercial use.

```
ip-radar/
  backend/   FastAPI + SQLite + agent worker + 2 MCP servers (Python 3.11+)
  web/       Next.js 16 dashboard (TypeScript, Tailwind 4, Framer Motion, Recharts, Lucide)
  .mcp.json  MCP client config for the two custom servers
```

## Quick start (macOS)

```bash
# 1. Backend: API + embedded agent worker on http://localhost:8000
cd ip-radar/backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env            # optional: every key is optional
./run.sh                         # loads the 50+ story seed snapshot on first run, then serves

# 2. Frontend on http://localhost:3000 (new terminal)
cd ip-radar/web
npm install
npm run dev
```

Open http://localhost:3000. The database is `backend/data/ip_radar.db` (SQLite in WAL mode).

Useful commands (run from `backend/`):

| Command | What it does |
|---|---|
| `.venv/bin/python -m ipradar.seed load` | Load `seed/seed_snapshot.json` into an empty database |
| `.venv/bin/python -m ipradar.seed build 70` | Rebuild the seed from live catalogs (about 10 minutes at polite rate limits) |
| `.venv/bin/python -m ipradar.seed demo` | Add one franchise labelled **DEMO DATA** so you can explore the creative pages |
| `.venv/bin/python -m ipradar.agents` | Run the worker as its own process (set `IPR_EMBEDDED_WORKER=0` for the API) |
| `.venv/bin/python -m pytest` | Run the test suite (offline; no network, no spend) |
| `.venv/bin/python -m ipradar.mcp_servers research` | MCP research server over stdio |
| `.venv/bin/python -m ipradar.mcp_servers production` | MCP production server over stdio |

### MCP servers

`ip-radar/.mcp.json` registers both servers for Claude Code (start Claude Code from the `ip-radar/` folder). Each exposes 10 of the 19 tools. Input schemas come from the same Pydantic models the REST API validates against. Each call passes through the same human gates and is written to the persistent `tool_call_logs` table.

- **Research server**: `discover_public_domain_stories`, `fetch_original_source`, `verify_publication_date`, `research_copyright_status`, `check_translation_rights`, `research_trademark_conflicts`, `analyze_audience_demand`, `calculate_ip_score`, `rank_franchise_opportunities`, `submit_for_approval`.
- **Production server**: `generate_franchise_bible`, `generate_character_bible`, `generate_season_outline`, `generate_episode_script`, `generate_animation_prompt`, `calculate_production_budget`, `generate_merchandise_concepts`, `submit_for_approval`, `update_production_status`, `export_franchise_package`.

Over MCP, `update_production_status` is always called as an *agent*. Agents cannot approve production, QC, distribution or visual assets: those are human decisions made in the dashboard.

## How it works

**Pipeline:** DISCOVERED → DEDUPLICATED → COPYRIGHT_RESEARCHED → TREND_ANALYZED → SCORED → EXECUTIVE_REVIEW → HUMAN_APPROVAL → FRANCHISE_DEVELOPMENT → SEASON_DEVELOPMENT → PRODUCTION_APPROVAL → ANIMATION → QUALITY_CONTROL → DISTRIBUTION_APPROVAL

**Twelve agents** share one persistent task queue (`agent_tasks`):
- **Supervision:** A12 Executive Producer chains the steps.
- **Discovery and research:** A01 IP Scout, A02 Copyright Investigator, A03 Trend Analyst and A04 Franchise Strategist.
- **Creative:** A05 Creative Director, A06 Screenwriter and A07 Character Designer.
- **Production:** A08 Production Engineer, plus A09–A11 for finance, merchandise and distribution.

The queue never holds two identical tasks: a dedupe key covers queued and running work, and a freshness window covers recently finished research. A failed task is retried once. A gate refusal is recorded as `blocked` and never retried. Each agent can be paused, and each task can be cancelled or retried. The worker requeues tasks orphaned by a restart and runs a scan every `interval_hours`.

**Human gates (enforced in the service layer, so REST, MCP and agents all hit them):**
1. **IP approval:** only GREEN stories can be approved. A score never overrides copyright: non-GREEN stories are ineligible however high they score.
2. **Production actions** (franchise bible, characters, seasons, scripts, prompts) require GREEN plus human approval.
3. **Season production approval** before any episode can enter animation, and every episode must be scripted first.
4. **QC and distribution approval:** human only. Nothing is ever published automatically.
5. **Manual overrides:** a copyright status override needs a recorded reason of at least 15 characters and creates a human-reviewed finding. A corrected publication date re-runs the analysis.

**Spend:**
- **LLM generation:** off by default. Enabling it in Settings is the authorization, and the monthly budget and per-task caps are enforced before each call. Usage is metered from the API's token counts.
- **Paid video generation:** never started by this app.
- **Production throughput:** capped by `max_episodes_per_month`.

### Copyright engine (`backend/ipradar/engines/copyright.py`)

The engine is date-aware: rules evaluate against an `as_of` date, so results move on each Public Domain Day.

- **United States:**
  - Published ≤ (year − 96): GREEN. Works published in 1930 or earlier are PD in 2026.
  - 1931–63: YELLOW, a renewal search is required. Foreign works from these years are RED because of URAA restoration.
  - 1964–77: RED.
  - 1978 and later: life + 70.
- **Other jurisdictions:** EU, UK, CA, JP, CN, AU and MX use life + N terms with their historical cutoffs.

Every finding lists its checks:
- **Dates:** the publication date (conflicting sources resolve to the later, conservative year and are flagged) and the author's death.
- **Rights flags:** Gutenberg and HathiTrust rights determinations.
- **Later contributions:** translator, editor and illustrator issues.
- **Known-risk watchlist:** trademarks, protected film designs, character owners and sensitivity notes.
- **Territory estimates.**

The engine never assumes a whole franchise is PD: for example, it notes that the 1931 Universal Frankenstein make-up is protected even though the novel is not. Each title has a downloadable Markdown/HTML report carrying the disclaimer.

### Scoring (`backend/ipradar/engines/scoring.py`)

| Dimension | Points |
|---|---|
| Copyright evidence | 20 |
| Audience demand | 15 |
| Franchise scalability | 15 |
| Storytelling potential | 10 |
| Animation feasibility | 10 |
| Viral potential | 10 |
| Merchandise potential | 10 |
| Competitive opportunity | 5 |
| Production economics | 5 |

Weights are editable in Settings and must total 100. Saving new weights re-scores every story.

Each dimension records:
- its rationale, evidence, confidence, missing data, risks and research date;
- its **basis**:
  - *measured*: a value retrieved from a named source;
  - *derived*: computed from research findings;
  - *assessed*: a genre-level judgement, labelled as such.

A score is **provisional** whenever a measured or derived dimension lacks data. Measured demand comes only from real catalog counts: Gutenberg 30-day downloads, Open Library want-to-read and edition counts, Internet Archive downloads, and YouTube views when a key is set. No traffic, audience size or demand figure is ever invented.

## Seed data

`backend/seed/seed_snapshot.json` holds **only genuine records** retrieved from Project Gutenberg's catalog feed and per-book RDF, Open Library and HathiTrust. Each record keeps its edition, source URL, retrieval timestamp, evidence rows, copyright finding and score.
- **Rebuild:** `python -m ipradar.seed build`.
- **Demo data:** demo records exist only if you run `seed demo`. They are flagged `is_demo` and shown with a **DEMO DATA** tag everywhere.

## Integrations: what is real and what is not

| Integration | Status |
|---|---|
| Project Gutenberg catalog CSV + book RDF | **Active.** Primary discovery and rights flag (1 request/s) |
| Gutendex | Fallback only; often slow or timing out |
| Internet Archive Advanced Search | Active (discovery for comics, African folklore, Chinese mythology) |
| Open Library Search | Active (first-publication evidence, demand proxies) |
| HathiTrust Bibliographic API | Active (rights codes by OCLC number) |
| Library of Congress JSON API | Best effort: rate-limited and sometimes returns 503 |
| Wikisource | Best effort: set `IPR_CONTACT` (Wikimedia rejects anonymous clients with 429) |
| Google Books | Unauthenticated calls are quota-limited; set `GOOGLE_BOOKS_API_KEY` |
| Standard Ebooks | **Link only.** OPDS feeds need Patrons Circle access (HTTP 401) |
| Duke CSPD, Cornell, US Copyright Office | **Reference links only.** No public APIs; renewal searches are manual (links provided) |
| USPTO trademarks | **Manual search link.** No API call is made |
| YouTube Data API | Only with `YOUTUBE_API_KEY`; otherwise demand stays provisional |
| Anthropic Claude | Optional creative generation (`claude-opus-5-5`); off until enabled in Settings |
| OpenArt | **Prompt export only.** No verified public video API, so nothing is called |
| Higgsfield | **Prompt export.** You can run prompts by hand through the Higgsfield MCP server in Claude Code, with explicit approval and your own credits; this app never calls it |

The app makes no fake integrations. No video is ever claimed as generated. Render with your own tool, paste the result URL into a review card, then approve, reject, revise or regenerate it.

## Finance defaults

| Assumption | Default |
|---|---|
| Cost per episode | $100 |
| Labor per episode | 1 hour |
| Client revenue per episode | $500 |
| Episodes per season | 18 (range 15–20) |
| Salary target | $150,000 |

- **Booked revenue** counts signed client episodes only, and is shown separately from **speculative** revenue (ads, sponsorship, merchandise and licensing).
- **Scenarios:** conservative, base and aggressive. All are arithmetic on your inputs; the view, RPM and merchandise inputs are placeholders to replace with your own data.
- **Break-even** shows the client episodes per month needed to cover fixed costs and salary, checked against the throughput cap.

## Assumptions

- **US is the default jurisdiction.** Foreign-origin detection is limited, so works from 1931–63 always need review.
- **Catalog publication dates are noisy.** Open Library's `first_publish_year` sometimes reflects a later edition. A post-cutoff catalog date that contradicts Gutenberg's US clearance is sent to human review rather than marked RED.
- **Category assignment uses catalog subjects and keyword rules.** "Assessed" score dimensions use genre priors, not market data.
- **Template generators** (used when the LLM is off) produce structured, clearly labelled scaffolds with `[PLACEHOLDER]` dialogue; they are not finished writing.
- **SQLite for the MVP.** `DATABASE_URL` accepts a PostgreSQL URL (`pip install "psycopg[binary]"`).
- **MacBook-friendly.** One process, no Docker, polite per-host throttles, and a disk HTTP cache in `backend/data/http_cache`.

## Testing

```bash
cd backend && .venv/bin/python -m pytest -q     # engines, gates, dedupe, finance, full pipeline + export
cd web && npm run typecheck && npm run build
```
