# Deployment — staging first

Nothing goes to a production site until every go-live gate in §6 is passed.
Order: **local → staging host → (gates) → production**.

## 1. Local (how the build session ran it)

The build session could not reach wordpress.org, downloads.wordpress.org,
wpackagist.org, GitHub zipballs or unpkg. npm and packagist metadata worked.
So local staging used:

- **WordPress 6.7-alpha** from the npm package
  `@wp-playground/wordpress-builds`, which bundles WordPress zips **and** the
  **SQLite Database Integration** plugin.
- Native **PHP 8.3** built-in server + SQLite, in a scratch directory outside
  the repo.

Consequences: **WooCommerce, WooCommerce Stripe Gateway, Action Scheduler
(ships inside WooCommerce), the WordPress MCP Adapter and WP-CLI were NOT
installed.** Anything that depends on them (checkout, ledger postings from
real orders, product seeding, abilities on WP ≥ 6.9) is untested.

Reproduce:

```bash
mkdir -p ~/roh-local && cd ~/roh-local
npm pack @wp-playground/wordpress-builds          # then extract the WP zip it contains
# unzip the bundled WordPress zip into ./wordpress
# copy the bundled sqlite-database-integration plugin into wordpress/wp-content/plugins/
# copy its db.copy to wordpress/wp-content/db.php (per that plugin's README)
cp wordpress/wp-config-sample.php wordpress/wp-config.php   # set salts; DB settings are ignored by SQLite drop-in
ln -s /path/to/roh-platform/wordpress/plugins/roh-* wordpress/wp-content/plugins/
ln -s /path/to/roh-platform/wordpress/themes/roh-heritage wordpress/wp-content/themes/
php -S 127.0.0.1:8080 -t wordpress
```

Then open `http://127.0.0.1:8080/wp-admin/install.php`. The SQLite database
(`wp-content/database/.ht.sqlite`) is git-ignored. Exact paths inside the npm
package vary by version — inspect it after `npm pack`.

## 2. Staging host

Use a host with PHP ≥ 8.1 (8.3 tested locally), MySQL 8 / MariaDB 10.6+,
HTTPS, SSH/SFTP and WP-CLI. A password-protected subdomain, `noindex`.

1. Install current WordPress (≥ 6.9 for the Abilities API).
2. Set in `wp-config.php`:
   ```php
   define( 'WP_ENVIRONMENT_TYPE', 'staging' );
   define( 'DISALLOW_FILE_EDIT', true );
   define( 'ROH_YOUTUBE_API_KEY', '' ); // optional
   ```
3. Install **WooCommerce** and **WooCommerce Stripe Gateway** (official
   plugin, slug `woocommerce-gateway-stripe`).
   - Stripe: **test mode only** on staging; test publishable/secret keys.
   - Enable **Apple Pay / Google Pay** via the Stripe gateway's Payment
     Request Buttons / Express Checkout setting; Apple Pay requires domain
     verification for the staging domain.
   - Configure the Stripe webhook to the gateway's own endpoint (shown in the
     gateway settings). ROH's settlement webhook is separate:
     `POST /wp-json/roh/v1/webhooks/settlement`, signed with `ROH_WEBHOOK_SECRET`
     (header `ROH-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.body">`, 300 s tolerance).
     Your reconciliation job (not Stripe directly) calls it once payouts are matched.
4. Copy code:
   ```bash
   rsync -a wordpress/plugins/roh-expedition-engine wordpress/plugins/roh-passport \
            wordpress/plugins/roh-agent-hq  user@host:/path/wp-content/plugins/
   rsync -a wordpress/themes/roh-heritage user@host:/path/wp-content/themes/
   ```
5. Activate in this order (dependencies first):
   1. `roh-expedition-engine` (tables, capabilities, `roh_owner` role)
   2. `roh-passport`
   3. `roh-agent-hq`
   4. theme `roh-heritage`
   ```bash
   wp plugin activate roh-expedition-engine roh-passport roh-agent-hq
   wp theme activate roh-heritage
   ```
6. Seed:
   ```bash
   php wp-content/plugins/roh-expedition-engine/bin/seed.php /path/to/wp-root               # expeditions, episodes, relics as DRAFTS (never pass --publish before approval)
   # optional, staging only: php …/bin/seed.php /path/to/wp-root --demo-ledger   (posts clearly flagged is_demo ledger rows)
   php /path/to/roh-platform/integrations/woocommerce/seed-products.php /path/wp-load.php --dry-run
   php /path/to/roh-platform/integrations/woocommerce/seed-products.php /path/wp-load.php
   ```
   Products are created as **drafts** with stock 0. The engine may also
   expose seeding as an admin action; check the plugin's README.
7. Policy pages: import `data/seed/pages/*.md` as **draft** pages.
8. Test: place Stripe test-mode orders (incl. a coupon, a bundle, a partial
   refund, a full refund, a disputed payment with Stripe test cards) and
   compare ledger rows with [`FINANCIAL_MODEL.md`](FINANCIAL_MODEL.md) §6.

## 3. Backups and rollback

Before **every** deploy to staging or production:

```bash
wp db export backups/roh-$(date +%Y%m%d-%H%M).sql
tar czf backups/uploads-$(date +%Y%m%d-%H%M).tgz wp-content/uploads
```

Also record the git commit of the code being replaced. Store backups off the
web root and off the server.

Rollback:

1. Enable maintenance mode.
2. Restore previous plugin/theme directories (previous commit).
3. If a schema migration ran (`roh_engine_db_version`,
   `roh_passport_db_version`, `roh_hq_db_version` changed), restore the DB
   export. **Ledger caution:** restoring a DB loses ledger rows written after
   the backup; re-sync orders from WooCommerce afterwards (delta postings
   make that idempotent) and note the restore in the audit log.
4. Restore uploads if they changed.
5. Disable maintenance mode; smoke-test public routes and checkout.

## 4. Production deploy

Same as staging, plus: live Stripe keys entered by the owner only, real
settlement webhook secret, caching excludes cart/checkout/account and
`/wp-json/roh/v1/admin/*`, uptime monitoring, daily off-site backups.

## 5. Updating

Deploy plugin updates to staging first, run the test orders again, then
production. Never edit plugin files on the server.

## 6. Go-live gates (all required, each recorded as an approval)

| Gate | Owner of decision |
|---|---|
| Physical garment samples approved (blank, colour vs. design boards, DTF resolution, puff vinyl placement, front/back, sizing) | owner |
| Real production costs entered (`_roh_cost_is_estimate` cleared) | owner |
| Policy pages reviewed by a qualified lawyer for the operating jurisdiction | owner + counsel |
| Stripe live keys, tax settings and payout account verified | owner |
| Cultural review of every public expedition text and image (honesty labels in place where not reviewed) | owner + Archivist / external reviewer |
| Demo mode off and demo ledger data removed | owner |
| Accessibility and performance check | owner |
| Backup + rollback rehearsed on staging | owner |
