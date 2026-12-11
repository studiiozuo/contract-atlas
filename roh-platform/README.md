# ROH — Relics of Humanity · platform

ROH is a cultural streetwear brand. An eligible portion of the **net
merchandise contribution** from each sale (default 70 % of positive net
contribution, after costs and a reserve) is allocated to documentary
expeditions about living craft traditions — porcelain in Jingdezhen
(CLAY & FIRE), Sashiko/Boro (MENDED HISTORY), hand-pulled noodles
(HAND-PULLED HERITAGE) and Afghan rug weaving (WOVEN MEMORY, remote/diaspora
production only). Customers buy merchandise; they are not investors and get
no financial return.

Stack: WordPress + WooCommerce + WooCommerce Stripe Gateway, plus custom
code in this repository.

## What's here

| Path | What |
|---|---|
| `wordpress/themes/roh-heritage/` | block theme (homepage tracker, expedition pages, map, shop blocks) |
| `wordpress/plugins/roh-expedition-engine/` | expeditions, funding ledger, milestones, budgets, webhooks, REST, seeder |
| `wordpress/plugins/roh-passport/` | supporter passport stamps and non-binding votes |
| `wordpress/plugins/roh-agent-hq/` | 12-agent task queue, approvals, asset registry |
| `integrations/woocommerce/` | draft product seeder, bundle/Stripe notes |
| `integrations/higgsfield/` | creative plan (48 items), cost guard + tests |
| `integrations/youtube/` | YouTube Data API v3 client with fixture mode, nocookie embeds |
| `integrations/wordpress/` | WordPress.com / MCP Adapter usage, abilities spec |
| `integrations/agents/` | external `claude_code` worker (separate workstream) |
| `data/seed/` | expeditions, products, episodes, relics, policy page drafts |
| `data/schemas/` | JSON Schemas (2020-12) for ledger, expedition, agent results, approvals, assets, milestones |
| `docs/` | `CONTRACT.md` (source of truth), architecture, financial model, deployment, MCP setup, agent ops, content guidelines |
| `assets/` | design references and approved media (empty — see READMEs) |

## Status (honest)

| Area | Status |
|---|---|
| Allocation calculator (engine) | unit-tested in plain PHP (`tests/php/engine`) |
| Passport | unit-tested in plain PHP (`tests/php/passport`) |
| Theme / plugins on WordPress | exercised only on local WordPress **6.7-alpha + SQLite** (no WooCommerce) — see `docs/DEPLOYMENT.md` |
| WooCommerce checkout, real orders → ledger, refunds, Stripe | **untested** — WooCommerce and Stripe gateway could not be installed (network policy) |
| Bundle inventory (SET/FULL) | written against documented Woo hooks; **untested** |
| Product seeder | `php -l` clean; Woo-absent path verified; **creation path untested** |
| Abilities API / MCP Adapter | **not exercised** (needs WP ≥ 6.9 + adapter plugin; neither available) |
| Higgsfield media | **blocked**: design boards not uploaded; balance 0 credits; nothing generated, no cost incurred |
| YouTube | no API key; fixture mode only; no episodes filmed |
| Policy pages | **drafts** — require owner and qualified legal review |
| Cultural content | provisional — pending research review |
| Production site / WordPress.com site | **none exists**; the connected WP.com account's 7 sites are unrelated and must not be touched |
| Garment samples, real costs | not yet; all costs are estimates |

## Quick start (local)

```bash
# tests
for f in tests/php/*/test-*.php; do php "$f"; done
(cd integrations/higgsfield && node --test)

# lint PHP
find wordpress integrations -name '*.php' -print0 | xargs -0 -n1 php -l

# local WordPress: see docs/DEPLOYMENT.md §1 (WordPress Playground build + SQLite + php -S)
cp .env.example .env   # fill locally; never commit
```

Then follow `docs/DEPLOYMENT.md` (staging first), `docs/MCP_SETUP.md`, and
read `CLAUDE.md` before using Claude Code on this repo.
