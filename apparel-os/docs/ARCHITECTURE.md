# Architecture

```
Browser (Next.js App Router, React 19, Tailwind v4, Motion, TanStack Query, cmdk, Recharts)
   │  same-origin JSON API (session cookie or secure approval token) — no secrets ever reach the client
   ▼
Next.js route handlers  (src/app/api/**)          proxy.ts: auth gate + security headers
   │
   ├── Services (src/lib/services/*)   designs · commerce · operations · catalog · settings · budget · events
   ├── Agents   (src/lib/agents/*)     registry of 12 agents · persistent task queue · handlers
   ├── Engines  (src/lib/engine/*)     pure: concepts · QC · IP screen · trends · listings · finance · milestones
   ├── Art      (src/lib/art/*)        procedural vector engine → resvg raster → PNG with pHYs/sRGB · mockups
   ├── Channels (src/lib/channels/*)   Shopify Admin GraphQL · WooCommerce REST v3 · Etsy Open API v3
   ├── AI       (src/lib/ai/claude.ts) Claude API: structured outputs, web search, budgets, refusal fallbacks
   └── Store    (src/lib/db.ts, storage.ts, secrets.ts)
           local JSON files (.data/)  ─or─  Supabase Postgres (jsonb docs, RLS) + private Storage bucket

Scheduler: Vercel Cron / `npm run worker` → /api/cron/tick → scheduleDue() → drain()
Imaging:   services/imaging (FastAPI + Pillow) — optional artwork normalisation
```

## Design lifecycle

1. **Queued** — `createDesigns` writes a design + version 1 (concept from the rule engine) and enqueues `design.generate` (capped by the daily design budget).
2. **Generating** — Claude (optional, budgeted) refines the concept under IP guardrails; the vector engine renders the artwork at the selected garment's print area (e.g. 15×18 in @ 300 DPI = 4500×5400 px), transparent, with pHYs 300 DPI + sRGB chunks.
3. **Processing → Quality Review** — `design.qc` decodes the stored PNG and measures it: resolution vs print area, DPI, transparency, clean edges, alpha halos, sRGB, composition, garment contrast, spelling (Claude or rules), typography, RGBA/8-bit, duplicates (hash + headline/style), IP screen. Mandatory failures auto-reject.
4. **Mockups** — front/back/close-up/flat/colour variants at true print scale on the selected garment.
5. **Pending Approval** — human decision only. Opening a link never approves; approve/reject need `confirm: true` from an explicit dialog. IP-flagged work needs an owner override.
6. **Approved** — the version is locked (immutable, hash-checked); a product record with SKU, variants, costs, contribution, SEO copy and per-channel draft listings is prepared → **Supplier Mapping**.
7. **Ready to Publish** — after the operator verifies the Tapstitch mapping checklist.
8. **Publishing → Published / Failed** — explicit publish per channel (or auto-publish if the owner enabled it). Idempotent: an existing external ID is updated, never duplicated.

Revisions never overwrite: every revision or import is a new `design_versions` row. A change after approval sets the design back to pending approval; the previously approved version stays locked. Approval links are revoked once a design is approved or rejected. Statuses: Queued, Generating, Processing, Quality Review, Pending Approval, Revision Requested, Approved, Rejected, Supplier Mapping, Ready to Publish, Publishing, Published, Failed.

## Task queue (`src/lib/agents/queue.ts`)

- Persistent `agent_tasks` rows: status, attempts, `runAfter`, lease, progress, cost, entity link, batch, idempotency key.
- `drain()` claims due tasks with an atomic conditional update (`db.claim`), runs the handler, retries with exponential backoff (`PermanentError` skips retries), and recovers expired leases after crashes.
- `scheduleDue()` enqueues each active agent's most recent due cron slot with an idempotency key, so overlapping ticks never double-run a shift.
- Drained by `/api/cron/tick`, `npm run worker`, and inline after mutating requests.
- Budgets: per-agent daily AI budgets plus global daily/monthly caps; exhausted budgets stop paid calls; the COO pauses agents with ≥3 failures in 24 h.

## Data model

Every table is `(id text pk, data jsonb, status text, updated_at)`; document shapes live in `src/lib/types.ts`.

users · agents · agent_tasks · batches · job_events · trends · collections · designs · design_versions · design_approvals · approval_tokens · graphic_assets · products (+ variants inline) · supplier_products · supplier_mappings · store_connections · channel_listings · orders (+ items inline) · fulfillment_events · marketing_campaigns · marketing_assets · customer_inquiries · sales_metrics · expenses · notifications · audit_logs · settings (budgets live here) · secrets (encrypted vault)

## Routes

Pages: `/` overview · `/trends` · `/studio` · `/approvals` · `/collections`, `/collections/[collectionId]` · `/products`, `/products/[productId]/preview` · `/publisher` · `/fulfillment` · `/orders`, `/orders/[orderId]` · `/marketing` · `/analytics` · `/finance` · `/agents`, `/agents/[agentId]` · `/activity` · `/integrations` · `/settings` · `/designs/[designId]` · `/designs/[designId]/versions` · `/designs/[designId]/preview` · `/designs/[designId]/approve` · `/review` (phone swipe review) · `/login`.

Absolute links use `APP_URL`, else the deployment origin last seen in a request — never a placeholder domain.

## Frontend

App shell with collapsible sidebar (15 sections + Activity), ⌘K command palette, `g`-key navigation, dark mode, notification center, toasts, skeletons, 150–250 ms Motion transitions honouring reduced motion. Charts follow the validated categorical palette, one axis, legends only for multi-series.
