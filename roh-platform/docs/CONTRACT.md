# ROH internal contract (shared between plugins, theme and agents)

This file is the source of truth for names that cross component boundaries.
Change it first, then the code.

## Money

All amounts are **integer minor units** (cents) with an ISO-4217 `currency`
(default `USD`). Never store floats. Format only at render time with
`roh_format_money( int $minor, string $currency = 'USD' ): string`.

## Expedition IDs

String IDs, zero-padded: `001`, `002`, `003`, `004`. Stored on:

- `roh_expedition` posts as meta `_roh_expedition_id`
- WooCommerce products as meta `_roh_expedition_id` (required on every ROH product)
- every ledger, milestone, stamp and budget row as `expedition_id`

## Public PHP API (provided by `roh-expedition-engine`)

All functions are safe to call from the theme; guard with `function_exists()`.

| Function | Returns |
|---|---|
| `roh_get_expeditions( array $args = [] ): array` | list of expedition arrays (see shape below); `$args['status']` filters |
| `roh_get_expedition( string $expedition_id ): ?array` | one expedition array |
| `roh_get_funding_summary( string $expedition_id ): array` | public-safe funding figures |
| `roh_get_milestones( string $expedition_id ): array` | milestone list with current status |
| `roh_get_platform_stats(): array` | homepage tracker figures |
| `roh_format_money( int $minor, string $currency = 'USD' ): string` | `$1,500` / `$12.34` |
| `roh_is_demo_mode(): bool` | true when figures come from fixtures, not real transactions |

### Expedition array shape

```
id, post_id, slug, number ("001"), title, original_apparel_title|null, season (int|null — release season; the founding four are 1),
country, continent, region_label, lat, lng, location_status ("provisional"),
craft_category, status (research|upcoming|active|production|completed|paused|cancelled),
palette [hex...], documentary_premise, heritage_overview,
potential_products [string...], sourcing_plan, risk_level (standard|elevated|high),
risk_notes, travel_authorized (bool, always false until owner approval),
documentary_available (bool), episode_id|null, collection_slug,
allocation_pct (int basis points, 7000 = 70%), budget_target (minor), currency, url
```

### Funding summary shape (public-safe)

```
expedition_id, currency,
gross_merchandise_sales,          // sum gross_revenue of sale lines minus refunds
net_contribution,                 // sum net_contribution
allocated_total,                  // sum expedition_allocation (all settlement states)
allocated_settled,                // allocation whose settlement_status = settled  (VERIFIED)
allocated_pending,                // allocation not yet settled (NOT available)
committed_costs, spent_costs,     // from approved budget lines
available_cash,                   // allocated_settled - spent - (committed - spent), floored at 0 for display
budget_target, progress_pct (0-100, from allocated_settled / budget_target),
supporters_verified,              // distinct customers with a settled, non-refunded line (count only)
next_milestone {key,label,threshold,remaining}|null,
is_demo (bool)
```

### Platform stats shape

```
active_expeditions, completed_expeditions, merchandise_revenue (gross, settled),
expedition_funds_allocated (settled), verified_supporters, documentary_milestones_achieved,
confirmed_artisan_partnerships, currency, is_demo, as_of (ISO-8601)
```

## Database tables (always `$wpdb->prefix . 'roh_…'`)

Owned by **roh-expedition-engine** (schema option `roh_engine_db_version`):
`roh_funding_ledger`, `roh_milestone_events`, `roh_expedition_budgets`,
`roh_webhook_events`, `roh_audit_log`.

Owned by **roh-passport** (option `roh_passport_db_version`): `roh_passport_stamps`.

Owned by **roh-agent-hq** (option `roh_hq_db_version`): `roh_agent_tasks`,
`roh_agent_runs`, `roh_approvals`, `roh_asset_registry`.

Audit logging from any plugin: `roh_audit( string $action, string $object_type, string $object_id, array $context = [] )`
(engine function; other plugins must guard with `function_exists`).

## Hooks fired by the engine

- `do_action( 'roh_ledger_entry_recorded', array $entry )` — after each append.
- `do_action( 'roh_order_settled', int $order_id, array $expedition_ids, int $customer_id, string $customer_email_hash )`
- `do_action( 'roh_order_fully_reversed', int $order_id, array $expedition_ids, int $customer_id )`
- `do_action( 'roh_milestone_status_changed', string $expedition_id, string $milestone_key, string $from, string $to, array $context )`

## Capabilities

`roh_view_dashboard, roh_manage_expeditions, roh_manage_agents, roh_manage_finances,
roh_approve_expenses, roh_approve_publication, roh_manage_artisans` — granted to
`administrator` on activation, plus role `roh_owner` with all of them.

## Approvals (roh-agent-hq)

`roh_request_approval( string $type, string $title, array $payload, array $opts = [] ): int`
types: `creative_spend, website_publication, product_publication, supplier_outreach,
production_expense, travel_expense, public_statement, milestone_transition`.
Statuses: `pending, approved, rejected, expired`. Nothing external happens before `approved`.

## Content honesty labels (theme + all plugins)

- Demo figures: visible label **"DEMO DATA — not real transactions"**.
- Unsourced relics: **"COMING SOON — NOT YET SOURCED"**.
- AI media: **"AI-generated concept — not documentary footage"**.
- Unreviewed facts: **"Provisional — pending cultural research review"**.

## Deviations from the original brief

- Post type `roh_production_update` (21 chars) exceeds WordPress's 20-character post type limit
  (register_post_type() rejects it). It is registered as **`roh_prod_update`** (label "Production Updates",
  archive `/updates/`).

## Ledger columns beyond the brief

`idempotency_key` (unique; sha256 of order|line|sequence), `product_id`, `sku`, `quantity`,
`cost_is_estimate`, `source_event`, `customer_ref` (HMAC of email with the site salt — never exposed
by any API or export), `is_demo`, `meta` (JSON: customer_id, seq), `settled_at`.
Monetary columns are immutable. Only `settlement_status`, `settled_at` and `reconciliation_status`
change, via audited methods (`Ledger::mark_order_settled`, `Ledger::set_reconciliation`).
`transaction_status` ∈ sale | refund | chargeback | reversal | adjustment.

## available_cash

`allocated_settled − committed_costs`, floored at 0. `committed_costs` already includes spent costs
(recording a spend raises committed to at least spent), so the code's form
`settled − spent − (committed − spent)` is the same quantity.

## Additional routes (roh/v1)

Engine: `GET /stats`, `POST /admin/ledger/settle`, `POST /admin/ledger/reconcile`,
`POST /admin/expeditions/{id}/milestones/{key}`, `POST /admin/budgets/{line}`, `POST /admin/settings`,
`POST /webhooks/settlement` (header `ROH-Signature: t=<unix>,v1=<hex HMAC-SHA256("t.body")>`,
300 s tolerance, dedupe on event_id).
Passport and HQ routes are listed in their plugin READMEs / docs/ARCHITECTURE.md.

## Addendum — Season 01 and garment images

- `season` (int|null) is part of the public expedition shape. The four
  founding expeditions are Season 1. Seeding is non-destructive: existing
  records gain new seed keys, but stored edits are never overwritten.
- `data/seed/products.json` products carry `images[]`
  (`{src, garment, view, source}`). `src` is theme-relative
  (`assets/garments/{exp}-{tee|hoodie|pants}-{front|back}.webp`) and `source`
  is the founding board in `assets/references/`. SET = hoodie + pants;
  FULL = tee + hoodie + pants. The WooCommerce seeder imports them once:
  front first as the product image, the rest as the gallery.
- The theme block `roh/season-experience` renders the season's chapters from
  `roh_get_expeditions()` filtered by `season`.
