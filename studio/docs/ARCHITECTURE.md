# Architecture

```
 Website (WordPress + WooCommerce + Stripe)          Founder / assistant
   │ [studio_*] shortcodes ── X-Studio-Key ──┐            │ password login (HMAC cookie)
   │ order.* webhook ── HMAC-SHA256 ─────────┤            ▼
   ▼                                         ▼      /admin Command Center (SPA)
                     FastAPI  app/main.py ◄──────────────┘
      ┌──────────────┬──────────────┬───────────────┬──────────────┐
   agents/        core.py        integrations/     storage.py     db.py
  (16 agents)   approvals,      claude, places,   Supabase       Supabase
                budgets,        website, woo,     Storage /      PostgREST /
                ledger, audit,  gmail, eleven-    local disk     SQLite (dev)
                agent runs      labs, ffmpeg
      ▲
   cron ── Bearer CRON_SECRET ── POST /api/cron/daily (Studio Director)
   customers ── /portal/<token> (hashed token) ── onboarding, uploads, approvals, revisions
```

## Data

Every table is `studio_<name>(id text, created_at, updated_at, data jsonb)` plus **generated columns** for the fields used in filters and reports (status, stage, score, amounts and so on).

- The app stores documents. Postgres indexes and constrains the generated columns: for example a unique `(kind, external_ref)` on the ledger for idempotent payments, and a unique `woo_order_id`.
- Updates go through `studio_patch(t, rid, patch)`, an atomic jsonb merge. Execute is granted to `service_role` only, and the table name is checked against a regex.
- RLS is enabled with no policies, so only the server's service-role key can read or write. Browsers never talk to Supabase.
- `studio_monthly_pnl` and `studio_pipeline_counts` are reporting views.

There are 19 tables: prospects, concepts, demos, outreach, suppression, inquiries, proposals, orders, projects, project assets, characters, render jobs, deliverables, revisions, approvals, ledger, agent runs, audit log and settings.

## Guarantees enforced in code

| Rule | Where |
|---|---|
| No outreach is sent without an approved request; postal address, unsubscribe link, suppression list, daily cap, cooling period and follow-up limit are re-checked at send time | `agents/outreach.py` |
| No paid generation without approval; render estimates refuse to run until the founder sets rates (no invented prices) | `agents/production.py`, `integrations/production_services.py` |
| No production spend before verified payment **and** an approved production budget; spend beyond budget needs an overrun approval | `core.check_project_budget`, `agents/sales.py` |
| Payment is verified by re-fetching the order from WooCommerce after the webhook signature passes; processing is idempotent | `agents/sales.process_woo_order` |
| Operating spend (Claude, Places, demos) stops at the monthly operating budget | `core.check_operating_budget` |
| Lead scores use only evidence found on the business's own site or listing; missing data scores 0 and is listed as missing | `agents/leads.score` |
| Refunds, discounts, publishing client work and new subscriptions all go through approval | `core.APPROVAL_KINDS` |
| SSRF guard and robots.txt on website fetches; path-traversal guard on files; signed media URLs; CSP without inline scripts; rate limits on public endpoints | `integrations/website.py`, `storage.py`, `main.py` |
| Every state change is written to `studio_audit_log`; every agent action to `studio_agent_runs` (the Agent Activity feed reads only these) | `core.audit`, `core.agent_run` |

## Roles

- **Founder**: everything, including approvals, catalog and settings edits, refunds, manual ledger entries and Woo sync.
- **Assistant**: can view, prepare drafts and request approvals. Cannot approve, spend, refund or change prices.
