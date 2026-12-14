# Studio Command Center

A sales-and-production system for a one-founder animation studio that sells short AI-assisted animated ads to small businesses. Sixteen agents do the work; the founder approves anything that spends money, contacts someone, refunds, discounts or publishes.

**What's here**

| Part | Path |
|---|---|
| FastAPI backend: 16 agents, approvals, budgets, ledger, about 85 routes | `app/` |
| Founder Command Center (single-page app at `/admin`) | `web/admin/` |
| Customer portal (`/portal/<token>`) | `web/portal/` |
| Supabase schema: document tables, RLS, atomic patch RPC, private bucket, P&L views | `supabase/migrations/0001_studio.sql` |
| WordPress plugin "Studio Connector" (packages, concept form, tracker, coupons) | `wordpress/studio-connector/` |
| Site pages: home, pricing, FAQ, portfolio, tracker, 13 industry pages, legal drafts | `wordpress/pages/` |
| WooCommerce product configuration, generated from the catalog | `woocommerce/products.json` |
| Environment template, MCP template, Dockerfile, cron | `.env.example`, `mcp/`, `Dockerfile`, `deploy/` |
| Integration tests (no network) | `tests/` |
| Docs | `docs/` |

**Docs**

- [Implementation plan and status](docs/PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Agent workflows](docs/AGENT_WORKFLOWS.md)
- [Install and deploy](docs/INSTALL_DEPLOY.md)
- [Founder approvals](docs/FOUNDER_APPROVALS.md)
- [Manual production runbook (Higgsfield / OpenArt)](docs/MANUAL_PRODUCTION.md)
- [Operating costs](docs/OPERATING_COSTS.md)

**Quick start (local, no external services)**

```bash
cd studio
python3 -m pip install -r requirements.txt
cp .env.example .env            # optional in development
uvicorn app.main:app --reload   # http://localhost:8000/admin
python3 -m pytest -q tests      # 32 tests, no outbound connections
```

With no keys set, the app runs on local SQLite and disk storage. Every feature that needs a missing integration says so in the dashboard (Integrations page) and offers its manual workflow instead. Nothing is simulated.
