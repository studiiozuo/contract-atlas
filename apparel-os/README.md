# Graphic Tee AI — agentic print-on-demand operating system

A browser-based command center for a one-person graphic-tee business. Twelve server-side agents find trends, design original artwork, inspect it, build mockups, prepare products, publish to Etsy / WooCommerce / Shopify, sync orders, track Tapstitch fulfillment, draft marketing and answer customers. **You approve every design and every live or paid action.**

> Nothing is simulated. A channel shows *Connected* only after a real API call succeeds; live-product buttons appear only when a channel returns a URL; analytics use synced orders only. Demo data exists only if you run `npm run seed:demo`, is badged **DEMO** everywhere and is excluded from analytics and finance.

## Quick start (local)

```bash
cd apparel-os
npm install
cp .env.example .env.local        # everything is optional for a local trial
npm run dev                       # http://localhost:3100
```

With no `APP_PASSWORD` the app runs as a single local operator (no login). With no `ANTHROPIC_API_KEY` the agents use the built-in deterministic engines (concepts, copy, QC), so you can generate, inspect, preview and approve designs without spending anything.

Then:
1. **AI Design Studio** → generate a few designs. Watch them move through Generating → Quality Review → Pending Approval (Agent Control Center shows the live feed).
2. **Design Approval Center** → preview, approve (explicit confirmation), request revisions (each one creates a new version), copy a secure approval link for your phone.
3. **Tapstitch Fulfillment** → enter a garment from your Tapstitch catalog and mark it verified; download the print file, set the product up in Tapstitch, confirm the mapping.
4. **Integrations** → connect Shopify / WooCommerce / Etsy, test the connection.
5. **Multichannel Publisher** → validate, publish as draft or live (live needs confirmation), open the live URL the channel returns.

## Deploy (Vercel + Supabase)

1. Create a Supabase project and run `supabase/migrations/20261214000000_init.sql` (SQL editor or `supabase db push`). It creates every table with RLS on (no anon access), the duplicate-order index, a locked-version trigger and a private `assets` storage bucket.
2. Import the repo into Vercel with **Root Directory = `apparel-os`**.
3. Set environment variables (see `.env.example`): at minimum `APP_URL`, `APP_PASSWORD`, `AUTH_SECRET`, `CRON_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; add `ANTHROPIC_API_KEY` to enable Claude.
4. `vercel.json` registers a daily cron on `/api/cron/tick`. On Vercel Pro, change it to every 5–15 minutes so hourly order sync and the afternoon/evening shifts run on time — or run the worker below.
5. Optional: deploy `services/imaging` (Docker) and set `IMAGING_SERVICE_URL` to accept JPEG/WebP or colour-managed artwork imports.

### Background worker (self-hosted / any host)

```bash
APP_URL=https://your-app.example.com CRON_SECRET=… npm run worker
```

The worker calls the protected tick endpoint every minute: scheduled shifts run with or without a Claude Code session. Mutating API requests also drain the queue inline (disable with `DISABLE_INLINE_WORKER=1`).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js app on port 3100 |
| `npm test` | Vitest: engines, PNG/QC, tokens & signatures, full design lifecycle |
| `npm run typecheck` | TypeScript |
| `npm run worker` | Scheduler/queue driver for self-hosting |
| `npm run seed:demo` (`-- --clear`) | Add / remove clearly labelled demo orders and inquiries |
| `npx tsx scripts/gen-agent-docs.ts` | Regenerate `agents/*.md` from the registry |
| `cd services/imaging && python -m pytest -q` | Imaging service tests |

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system design, data model, queue, routes
- [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) — every integration, what is automated vs assisted, and known limitations
- [docs/SECURITY.md](docs/SECURITY.md) — auth, approval links, secrets, webhooks, data protection
- [agents/](agents/README.md) — the twelve agents
- [CLAUDE.md](CLAUDE.md) — guide for Claude Code operator and developer sessions
