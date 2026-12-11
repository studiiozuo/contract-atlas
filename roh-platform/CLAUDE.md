# CLAUDE.md — guidance for Claude Code sessions on ROH

Read first: `docs/CONTRACT.md` (cross-component names — change it first, then
code), `docs/FINANCIAL_MODEL.md`, `docs/CONTENT_GUIDELINES.md`.

## Hard rules

1. **No spend.** Never buy plans, domains, credits, ads, samples or anything
   else. Never run a paid generation (Higgsfield) without an approved
   `creative_spend` request covering that exact batch. Estimate-cost calls are fine.
2. **No publishing.** Pages, products, posts, videos and social content are
   created as drafts only. Publication requires a `website_publication` /
   `product_publication` / `public_statement` approval by the owner.
3. **No supplier, artisan or partner contact.** Draft outreach only;
   sending needs a `supplier_outreach` approval and is done by a human.
   No travel booking, ever (`travel_authorized` stays false).
4. **Never touch unrelated WordPress.com sites.** The connected WP.com
   account has 7 unrelated production sites (PixelSpun, Fitment Foundry,
   R.O.G.U.E., Free Tha Solid, Tee Escapes, Gang Sheets Builder, National
   Bag Grabbers). No ROH site exists yet. Before any site-specific MCP call,
   verify the target's ID is the ROH site; if unsure, stop and ask.
5. **Staging first.** Local → staging → production after the go-live gates
   in `docs/DEPLOYMENT.md` §6.
6. **Money in integer minor units** with an ISO currency. No floats.
   Percentages in basis points. Never change the ledger to update or delete
   rows — append deltas.
7. **Honesty labels** (exact text): "DEMO DATA — not real transactions",
   "COMING SOON — NOT YET SOURCED", "AI-generated concept — not documentary
   footage", "Provisional — pending cultural research review".
8. No fake scarcity, reviews, testimonials, supporter counts or funding
   figures. Customers are not investors; never write "donation",
   "invest", "returns", "100 % of proceeds".
9. Secrets live in `.env` / `wp-config.php`, never in git.
10. Don't overstate status. If something was not run, say "untested".

## Environment facts (as of the build session)

- Network blocked: wordpress.org, downloads.wordpress.org, wpackagist.org,
  GitHub zipballs, unpkg. npm and packagist metadata work. WooCommerce,
  Stripe gateway, Action Scheduler, MCP Adapter, WP-CLI and PHPUnit were not
  installable.
- Local WordPress 6.7-alpha (npm `@wp-playground/wordpress-builds` + SQLite)
  on PHP 8.3. Abilities API needs WP ≥ 6.9 — guard with
  `function_exists( 'wp_register_ability' )`.
- Higgsfield MCP: 0 credits, CLI not installed. YouTube: no key.
- Design boards for the four collections are in `assets/references/` (uploaded
  by the owner). Garment cutouts in the theme come from them via
  `scripts/garment-cutouts/`.

## How to run checks

```bash
tests/run.sh /path/to/wordpress                         # all suites (integration ones need a WP path)
(cd integrations/higgsfield && node --test)               # cost guard
find wordpress integrations -name '*.php' -print0 | xargs -0 -n1 php -l
php integrations/woocommerce/seed-products.php /path/to/wp-load.php --dry-run
```

## Conventions

- Tables: `$wpdb->prefix . 'roh_…'`; owners per `CONTRACT.md`.
- Expedition IDs are strings `001`–`004`.
- Theme reads data only through engine functions guarded by `function_exists()`.
- Cross-plugin audit: `roh_audit()` (guard with `function_exists`).
- Agents roster: `wordpress/plugins/roh-agent-hq/data/agents.json`.
- JSON Schemas in `data/schemas/` (draft 2020-12).
