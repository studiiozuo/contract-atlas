# Agent Operations

ROH is operated with help from 12 software agents managed in **roh-agent-hq**
(tables `roh_agent_tasks`, `roh_agent_runs`, `roh_approvals`,
`roh_asset_registry`). Agents draft, research, check and propose. **They do not
spend money, publish, contact suppliers or artisans, or book travel.** Those
actions require an approved request (`roh_request_approval()`), and the
action itself is then carried out or explicitly confirmed by a human.

The source of truth for the roster is
`wordpress/plugins/roh-agent-hq/data/agents.json` (HQ reads it; `agents/*.md`
are generated from it by `integrations/agents/generate-agent-docs.mjs`). The
table below mirrors that file at the time of writing — if they differ, the
JSON wins.

## 1. Roster

| # | Key | Agent | Mandate | Approval types it may request |
|---|---|---|---|---|
| 01 | `archivist` | THE ARCHIVIST | Cultural research lead; sourced dossiers so nothing is published from assumption | `public_statement` |
| 02 | `explorer` | THE EXPLORER | Destinations, routes, budgets and safety research — never books anything | `travel_expense` |
| 03 | `artisan-scout` | THE ARTISAN SCOUT | Finds workshops, drafts respectful outreach (not sent), keeps supplier CRM honest | `supplier_outreach`, `production_expense` |
| 04 | `designer` | THE DESIGNER | Garment and artwork analysis; collections on-brand and production-ready | `creative_spend`, `product_publication` |
| 05 | `director` | THE DIRECTOR | Scripts, shot lists, production plans (six-act structure) | `production_expense`, `public_statement` |
| 06 | `creative-studio` | THE CREATIVE STUDIO | AI media via Higgsfield within an approved credit budget, always disclosed as AI | `creative_spend`, `website_publication` |
| 07 | `merchant` | THE MERCHANT | WooCommerce products accurate, stocked, honestly merchandised | `product_publication`, `website_publication` |
| 08 | `treasurer` | THE TREASURER | Reconciles revenue/expenses; reports verified funding only | `production_expense`, `travel_expense`, `milestone_transition` |
| 09 | `distributor` | THE DISTRIBUTOR | Social, YouTube and newsletter plans; nothing goes out without approval | `public_statement`, `website_publication` |
| 10 | `curator` | THE CURATOR | Provenance and archive; every relic/artisan profile documented before listing | `product_publication`, `website_publication` |
| 11 | `compliance-guardian` | THE COMPLIANCE GUARDIAN | Cultural accuracy, claims, trade, payments, privacy, rights, travel safety | `public_statement` |
| 12 | `commander` | THE COMMANDER | Orchestrator; assigns/prioritises work, prepares the owner's daily approval queue | — |

## 2. Task queue

A task row (`roh_agent_tasks`) has: agent, title, instructions, inputs,
priority, `executor`, status (`queued → claimed → running → done | failed |
needs_approval | cancelled`), budget limits, created_by, timestamps.
Every attempt is a `roh_agent_runs` row with the result payload, cost and
duration.

Results must validate against
[`data/schemas/agent-task-result.schema.json`](../data/schemas/agent-task-result.schema.json):

```json
{
  "summary": "…",
  "outputs": [{ "type": "markdown", "title": "…", "content": "…" }],
  "citations": [{ "title": "…", "url": "https://…", "accessed": "2026-12-11" }],
  "requires_approval": { "type": "public_statement", "reason": "…" },
  "next_tasks": [{ "agent": "archivist", "title": "…" }]
}
```

Tasks are created in wp-admin (HQ) or via `POST /wp-json/roh/v1/admin/tasks`
(`roh_manage_agents`). Listing: `GET /admin/agents`.

## 3. Executors

| Executor | Where it runs | What it may do |
|---|---|---|
| `internal` | inside WordPress (PHP, cron / Action Scheduler when WooCommerce is present) | deterministic jobs: reconciliation, milestone eligibility checks, reminders, data validation. No LLM calls required. |
| `claude_code` | external worker `integrations/agents/worker.mjs` (another workstream) on an operator machine | claims queued tasks over the private REST API with an application password, runs them with Claude Code, posts a schema-valid result. It has no wp-admin login, no payment credentials, no supplier contact channels. |

The worker must only touch the ROH site, never the unrelated WordPress.com
sites listed in [`MCP_SETUP.md`](MCP_SETUP.md).

## 4. Approval gates

`roh_request_approval( $type, $title, $payload, $opts )` with types
`creative_spend, website_publication, product_publication, supplier_outreach,
production_expense, travel_expense, public_statement, milestone_transition`.

- Statuses: `pending → approved | rejected | expired`.
- Decision via HQ or `POST /wp-json/roh/v1/admin/approvals/{id}` by a user
  with the matching capability (`roh_approve_expenses` for spend types,
  `roh_approve_publication` for publication/statement types).
- **Nothing external happens before `approved`.** An approval authorises one
  specific payload (amount, recipient, page, asset); changes need a new
  approval.
- Expired approvals must be re-requested.
- `travel_authorized` stays `false` for every expedition until the owner
  explicitly approves travel. Expedition 004 (WOVEN MEMORY) is remote /
  diaspora production only.

## 5. Budgets

- **Creative credits** (Higgsfield, used only by `creative-studio`): `HIGGSFIELD_CREDIT_BUDGET` per approval
  window and `HIGGSFIELD_MAX_CREDITS_PER_ITEM`.
  `integrations/higgsfield/cost-guard.mjs` splits a plan into items that fit
  and items that need approval. Current balance: **0 credits** — all
  generation is blocked.
- **LLM usage** for `claude_code` tasks: per-task token/cost cap in the task
  row; the worker stops and reports when exceeded.
- **Expedition budgets**: `roh_expedition_budgets` lines are placeholders
  until a `production_expense` / `travel_expense` approval commits them.
  Agents never mark anything as spent; the Treasurer reconciles what humans
  have paid.

## 6. Daily Commander queue

Each morning the Commander produces one brief for the owner:

1. Pending approvals (oldest first) with the exact payload to approve.
2. Ledger/settlement anomalies from the Treasurer (unsettled > N days,
   negative balances, estimate costs still in use).
3. Milestones newly eligible (settled allocation crossed a threshold).
4. Tasks blocked and why (e.g. "design boards not uploaded", "0 credits",
   "WooCommerce not installed").
5. Today's proposed tasks per agent, max 3 each.

The owner approves/rejects; the Commander only queues work.

## 7. Audit log

Every task creation, claim, result, approval request and decision, settings
change, seeding run, publication and asset registration is written with
`roh_audit( $action, $object_type, $object_id, $context )` to
`roh_audit_log` (actor, hashed IP, context JSON, timestamp). Audit rows are
never edited. Secrets and personal data are not written to `context`.

## 8. Standing rules for all agents

- No spend, no publishing, no supplier/artisan contact, no travel booking.
- No fabricated facts, quotes, reviews, supporter counts or scarcity.
- Use the honesty labels from `CONTRACT.md` on every draft that needs them.
- Cite sources for cultural/historical claims; unreviewed claims carry
  **"Provisional — pending cultural research review"**.
- Money in integer minor units.
- Staging first.
