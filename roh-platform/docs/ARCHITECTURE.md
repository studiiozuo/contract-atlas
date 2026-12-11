# ROH Platform Architecture

ROH — Relics of Humanity — is a cultural streetwear brand. An eligible share of
the net contribution from merchandise sales is allocated to documentary
expeditions about living craft traditions. The platform is WordPress +
WooCommerce with four custom components. Cross-component names are defined in
[`CONTRACT.md`](CONTRACT.md) (source of truth); money rules are in
[`FINANCIAL_MODEL.md`](FINANCIAL_MODEL.md).

## 1. Components

| Component | Path | Responsibility |
|---|---|---|
| **roh-heritage** (block theme) | `wordpress/themes/roh-heritage/` | Public presentation: homepage tracker, expedition pages, collections, episodes, relics, policy pages. Reads data only through the engine's public PHP API (`roh_get_expeditions()`, `roh_get_funding_summary()`, …) guarded with `function_exists()`. Renders honesty labels. Never writes money data. |
| **roh-expedition-engine** (plugin) | `wordpress/plugins/roh-expedition-engine/` | `roh_expedition` post type, funding ledger, milestones, budgets, webhook intake, audit log, public + admin REST API, abilities (when the Abilities API exists), seeders. Owns money. |
| **roh-passport** (plugin) | `wordpress/plugins/roh-passport/` | Supporter "passport": opt-in signup, stamps per expedition awarded from `roh_order_settled`, revoked on `roh_order_fully_reversed`, non-binding votes. |
| **roh-agent-hq** (plugin) | `wordpress/plugins/roh-agent-hq/` | Admin "HQ" for the 12 operating agents (roster: `data/agents.json`): task queue, runs, approvals, asset registry, budgets, Commander daily queue. |
| WooCommerce + WooCommerce Stripe Gateway | third-party | Catalogue, cart, checkout, orders, refunds, payment (test mode on staging). **Not installed in the build session** (network policy blocked downloads). |
| External worker | `integrations/agents/worker.mjs` (separate agent's work) | Optional `claude_code` executor that claims tasks over the private REST API and returns results matching `data/schemas/agent-task-result.schema.json`. |
| Integrations | `integrations/{woocommerce,higgsfield,youtube,wordpress}/` | Product seeder, creative plan + cost guard, YouTube metadata client, MCP notes. |

## 2. Data flow

```mermaid
flowchart LR
  C[Customer checkout<br/>WooCommerce + Stripe] -->|order paid / refunded| E1[Engine: order listener]
  S[Signed settlement event<br/>reconciliation job] -->|POST /roh/v1/webhooks/settlement| W[Webhook intake<br/>dedupe by event_id]
  W --> E1
  E1 -->|recompute line target state,<br/>append delta| L[(roh_funding_ledger)]
  L -->|roh_ledger_entry_recorded| M[Milestone evaluator]
  M -->|threshold reached on settled allocation| A1[Approval: milestone_transition]
  A1 -->|approved| ME[(roh_milestone_events)]
  ME -->|roh_milestone_status_changed| P
  L -->|roh_order_settled /<br/>roh_order_fully_reversed| P[roh-passport stamps]
  L --> HQ[roh-agent-hq dashboard]
  L --> T[Theme: public funding summary<br/>settled figures only]
  B[(roh_expedition_budgets)] --> T
  B --> HQ
```

Order of operations for a paid order:

1. WooCommerce marks the order paid → engine computes each ROH line's target
   state and appends delta rows (`pending`).
2. Settlement (signed settlement webhook, manual cash reconciliation in admin,
   or optional auto-maturity after `roh_settlement_delay_days`, default off) marks
   the rows `settled` → `roh_order_settled` fires.
3. The milestone evaluator compares `allocated_settled` to thresholds; a
   reached threshold creates a `milestone_transition` approval. Only after
   approval is a `roh_milestone_events` row written and
   `roh_milestone_status_changed` fired.
4. Passport listens for `roh_order_settled` and awards one stamp per
   expedition per customer; it revokes on `roh_order_fully_reversed`.
5. HQ and the theme read the ledger through engine functions / REST.

```mermaid
sequenceDiagram
  participant Woo as WooCommerce
  participant Eng as Engine
  participant Led as roh_funding_ledger
  participant HQ as roh-agent-hq
  participant Pass as roh-passport
  Woo->>Eng: woocommerce_payment_complete(order)
  Eng->>Led: append sale deltas (pending)
  Eng-->>HQ: roh_ledger_entry_recorded
  Note over Eng: settlement delay / reconciliation
  Eng->>Led: settle rows
  Eng-->>Pass: roh_order_settled(order, expedition_ids, customer, email_hash)
  Woo->>Eng: woocommerce_order_refunded(order)
  Eng->>Led: append negative deltas (immediately counted)
  Eng-->>Pass: roh_order_fully_reversed (if fully reversed)
```

## 3. Database tables

All tables use `$wpdb->prefix . 'roh_…'`.

| Owner | Table | Purpose |
|---|---|---|
| engine (`roh_engine_db_version`) | `roh_funding_ledger` | append-only per-line delta postings; unique `idempotency_key`; `customer_ref` is an HMAC hash |
| engine | `roh_milestone_events` | approved milestone status transitions |
| engine | `roh_expedition_budgets` | budget lines: estimate, committed, spent, approval ref |
| engine | `roh_webhook_events` | inbound webhook events keyed by provider `event_id` (dedupe) |
| engine | `roh_audit_log` | who/what/when for every sensitive action (`roh_audit()`) |
| passport (`roh_passport_db_version`) | `roh_passport_stamps` | one stamp per customer per expedition, with revocation |
| agent-hq (`roh_hq_db_version`) | `roh_agent_tasks` | task queue |
| agent-hq | `roh_agent_runs` | each execution attempt and its result |
| agent-hq | `roh_approvals` | approval requests and decisions |
| agent-hq | `roh_asset_registry` | registered creative assets + metadata (see `data/schemas/asset-metadata.schema.json`) |

## 4. REST API (`/wp-json/roh/v1/…`)

### Public (read-only, cacheable, settled/public-safe figures only)

| Method | Route | Returns |
|---|---|---|
| GET | `/expeditions` | list of expedition arrays (CONTRACT shape), `?status=` filter |
| GET | `/expeditions/{id}` | one expedition + public funding summary |
| GET | `/expeditions/{id}/milestones` | milestone list with current status |
| GET | `/episodes` | planned/released episodes (YouTube IDs only when real) |
| GET | `/relics` | relic listings with provenance status labels |
| GET | `/stats` | platform stats (CONTRACT shape) for the homepage tracker |

### Private (require capability + REST nonce or application password)

| Method | Route | Capability |
|---|---|---|
| GET | `/admin/dashboard` | `roh_view_dashboard` |
| GET | `/admin/ledger` | `roh_manage_finances` |
| GET | `/admin/agents` | `roh_manage_agents` (roh-agent-hq — route not found in code at time of writing) |
| POST | `/admin/tasks` | `roh_manage_agents` (roh-agent-hq — route not found in code at time of writing) |
| POST | `/admin/ledger/settle` | `roh_manage_finances` (manual cash reconciliation) |
| POST | `/admin/ledger/reconcile` | `roh_manage_finances` |
| POST | `/admin/expeditions/{id}/milestones/{key}` | `roh_manage_expeditions` |
| POST | `/admin/budgets/{line}` | `roh_approve_expenses` |
| POST | `/admin/settings` | `roh_manage_finances` |
| POST | `/admin/approvals/{id}` | type-specific: `roh_approve_expenses` (spend types), `roh_approve_publication` (publication / statement types), `roh_manage_expeditions` (milestone_transition) — roh-agent-hq; route not found in code at time of writing |

### Passport

| Method | Route | Auth |
|---|---|---|
| POST | `/passport/signup` | public, nonce + rate limit + explicit consent flag |
| GET | `/passport/me` | logged-in customer |
| POST | `/passport/vote` | logged-in customer with ≥1 stamp; votes are non-binding |
| GET/POST | `/passport/confirm`, `/passport/proposals`, `/passport/preferences` | also registered by roh-passport (double opt-in confirmation, vote proposals, preferences) — see `includes/rest.php` |

### Webhook

| Method | Route | Auth |
|---|---|---|
| POST | `/webhooks/settlement` | header `ROH-Signature: t=<unix>,v1=<hex HMAC-SHA256("t.body", ROH_WEBHOOK_SECRET)>`, 300 s tolerance; dedupe by `event_id` in `roh_webhook_events` |

Exact route registration lives in the plugins; verify with
`GET /wp-json/roh/v1` on a running site.

## 5. Capabilities

`roh_view_dashboard, roh_manage_expeditions, roh_manage_agents,
roh_manage_finances, roh_approve_expenses, roh_approve_publication,
roh_manage_artisans` — granted to `administrator` on activation, and to role
`roh_owner` (all of them). Agents never hold capabilities themselves; an
agent's work is executed under a service user whose rights are limited to
task/result endpoints, and anything consequential goes through an approval.

## 6. Security model

- **Money integrity:** append-only ledger, integer minor units, delta
  postings, idempotent re-processing, settled-only public figures.
- **Approval gates:** `roh_request_approval()` for `creative_spend,
  website_publication, product_publication, supplier_outreach,
  production_expense, travel_expense, public_statement, milestone_transition`.
  Nothing external happens before `approved`. `travel_authorized` is always
  `false` until the owner approves.
- **REST:** every private route has a `permission_callback` checking a ROH
  capability; inputs sanitized and validated against schemas; outputs escaped
  by the theme at render. Public routes expose no personal data and no
  pending/unsettled figures as "available".
- **Webhooks:** signature check before storage; replay protection by
  `event_id` and timestamp tolerance; no secrets in logs.
- **Personal data:** passport stores a hashed email reference
  (`customer_email_hash`), not raw emails in ROH tables; supporter counts are
  counts only.
- **Secrets:** API keys (Stripe, YouTube, Higgsfield) come from constants or
  environment, never committed; `.env` is git-ignored.
- **Audit:** `roh_audit()` writes to `roh_audit_log` for approvals,
  settings changes, ledger re-syncs, seeding, publication and agent runs.
- **External MCP:** the WordPress.com account connected to Claude Code holds
  unrelated production sites. They must never be modified
  (see [`MCP_SETUP.md`](MCP_SETUP.md)).

```mermaid
flowchart TB
  subgraph Public
    V[Visitor] --> TH[Theme]
    V --> PR[Public REST]
  end
  subgraph Private
    O[Owner / roh_owner] --> AD[wp-admin + HQ]
    WK[claude_code worker<br/>application password] --> PRIV[Private REST]
  end
  PRIV -->|capability check| HQT[(agent tables)]
  AD -->|approve| APR[(roh_approvals)]
  APR -->|approved only| EXT[External action:<br/>publish / spend / outreach]
  TH -->|read-only API| ENG[Engine]
  PR --> ENG
```

## 7. Honesty labels

Rendered by the theme and any plugin output, exactly as in CONTRACT.md:
**"DEMO DATA — not real transactions"**, **"COMING SOON — NOT YET SOURCED"**,
**"AI-generated concept — not documentary footage"**,
**"Provisional — pending cultural research review"**.
