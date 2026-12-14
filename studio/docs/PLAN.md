# Implementation plan and status

The guiding priority: **launch a working sales system first, and build expensive production automation second.** Numerical targets (100 discovered / 20 selected per day, margins and so on) are initial operating goals, not promised results.

## What the environment had (inspected at build time)

| Integration | Status | How the studio uses it |
|---|---|---|
| Claude API | Adapter built; needs `ANTHROPIC_API_KEY` | Research, concepts, outreach drafts, replies, briefs, scripts, storyboards |
| Supabase | One existing project, shared with another app. The migration is **not applied yet** (needs founder go-ahead). Tables use a `studio_` prefix to avoid collisions. | Database and private file storage |
| WordPress.com | Connected, but none of the 8 existing sites is a studio site | Public website, through the plugin and pages in `wordpress/` |
| WooCommerce + Stripe | Not connected | Checkout. Adapter, webhook verification, refunds and coupons are built and need REST keys |
| Gmail | Connected to Claude, but the app needs its own OAuth client | Sends outreach only after approval; copy/paste fallback |
| Higgsfield | Connected; Plus plan, **0 credits** | Manual production workflow (renders registered back) |
| OpenArt, ElevenLabs, Grokbot | Not connected | OpenArt is manual. ElevenLabs has a REST adapter (needs a key; otherwise upload a licensed VO). Grokbot has no adapter: no supported API was available to integrate, so it is not used. |
| FFmpeg | Available | Assembly, mix, loudness, subtitles, logo, formats |
| Google Places | Adapter built; needs a key | Lead discovery (Claude web research or CSV import otherwise) |

## Phases

| Phase | Scope | Status |
|---|---|---|
| 1. Sales core | Catalog, discovery, dedupe, evidence-based scoring, Command Center, approvals, audit log | ✅ Built and tested |
| 2. Conversion | Concepts, demo scripts/storyboards, compliant outreach queue, inquiries, proposals with checkout links, discounts as coupons | ✅ Built and tested |
| 3. Payment → onboarding | Verified Woo webhook, payment confirmation by re-fetch, projects per video, production budgets, customer portal, brief, script, storyboard | ✅ Built and tested |
| 4. Production | Render cost estimates and budget enforcement, manual Higgsfield/OpenArt registration, FFmpeg post-production, QA, delivery, revisions | ✅ Built (generation itself is manual) |
| 5. Finance & retention | Ledger, margins, unit economics, refunds, portfolio permission, recommendations | ✅ Built and tested |
| 6. Production automation | Direct API generation adapters | ⏳ Waiting for supported APIs and credits; the manual workflow covers it until then |

## Go-live checklist (founder)

1. Choose the hosting provider and domain. Set the secrets from `.env.example`.
2. Approve applying `supabase/migrations/0001_studio.sql` (to the existing project, or to a new one for isolation).
3. Create or choose the WordPress site. Install WooCommerce, the Stripe gateway and the Studio Connector plugin. Publish the pages from `wordpress/pages/` after legal review.
4. Create WooCommerce REST keys and the webhook. Run **Catalog → Sync to WooCommerce**.
5. Set the postal address, Gmail OAuth, Places key and production rates (Settings).
6. Run discovery by hand a few times, then enable the daily workflow.
