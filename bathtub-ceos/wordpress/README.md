# BATHTUB CEOs on WordPress + WooCommerce (Phase 3)

There are two parts:

| Part | What it is | Owns |
|---|---|---|
| `themes/bathtub-ceos` | A classic PHP theme generated from the preview sources | Look, layout, front-end JS |
| `plugins/bathtub-ceos-core` | The business rules | Drafts, approvals, preview links, audit log, commerce and payment guards, catalogue import, supplier export |

The theme never decides who can see or buy anything. Without the plugin it shows no products.

Tested locally on WordPress 7.2, WooCommerce 11.3.2 and PHP 8.3. **Nothing has been deployed anywhere.**

## Build

```bash
npm run build          # preview + CSS + vendor + theme (runs build:theme)
npm run package:wp     # dist/bathtub-ceos-theme.zip + dist/bathtub-ceos-core.zip
```

`scripts/build-theme.mjs` turns the same source files the preview uses into the theme:
- `src/partials/*` become `header.php` and `footer.php`.
- `src/pages/*` become `parts/main-*.php`.
- `preview/assets` is copied into the theme.
- `data/catalog.json` (the importer's input) and the separate print artwork are written into the plugin.

Edit the sources, not the generated files. The preview and the theme cannot drift apart.

## Local test site (Docker)

```bash
npm run build && npm run wp:up                                   # http://localhost:8080
alias wpl='docker compose -f wordpress/docker-compose.yml run --rm cli'
wpl core install --url=http://localhost:8080 --title="BATHTUB CEOs (local)" \
    --admin_user=founder --admin_password='choose-one' --admin_email=you@example.test --skip-email
# WooCommerce: download https://downloads.wordpress.org/plugin/woocommerce.latest-stable.zip,
# then upload it in wp-admin, or unzip it into the wp volume's wp-content/plugins.
wpl plugin activate woocommerce bathtub-ceos-core
wpl theme activate bathtub-ceos
wpl bathtub setup      # pages, front page, pretty permalinks, WC coming-soon off, attribution cookies off
wpl bathtub import     # 15 DRAFT variable products, 197 variations, mockup images
wpl bathtub status     # launch switches and what each still needs
```

## What the plugin enforces

**Drafts until approved.**
- Products can only be published from **BATHTUB CEOs → Approvals**, and only by a user with the `bc_approve` capability. On activation, administrators get it.
- Publishing needs three ticks: *Artwork final*, *Supplier availability confirmed*, *Price confirmed*, with the price shown. An optional note can be added.
- Every other route is forced back to draft and logged as `product.publish_blocked`: the editor's Publish button, quick edit, the REST API, `wp post update`, `$product->save()` and `wp_publish_post()`.
- Two hooks enforce this: `wp_insert_post_data` and `transition_post_status`.

**Price changes on live products.**
- The old price stays. The change is filed as a request (`price.change_requested`), and the founder approves or rejects it on the Approvals screen.
- Draft prices can be edited freely. They are confirmed in the publish checklist.

**Launch switches.** All three are off by default, founder-only and audited, and each lists what it still needs:
- **Site public.** While off, visitors see `coming-soon.php`. The founder and preview-link holders see the whole store, including drafts, with a status bar on every page. WooCommerce's own coming-soon mode is turned off by `wp bathtub setup` so the two don't clash.
- **Ordering.** Products are purchasable only when this is on, the product is live, and its supplier is confirmed. Otherwise WooCommerce shows "Pre-release — not available to order yet". It requires the site to be launched, at least one live product, and published Terms, Privacy and Refund/returns pages.
- **Payments.** While off, no gateway is offered at checkout. It requires Ordering and an enabled gateway in WooCommerce → Settings → Payments.
  - Credentials live only in WooCommerce/the gateway.
  - The plugin never sees card data.

**Preview links** (BATHTUB CEOs → Preview links).
- Each link uses a 32-byte random token. Only its SHA-256 hash is stored, so the link is shown once.
- Links expire after 1–30 days and can be revoked.
- Opening a link sets an `HttpOnly`, `SameSite=Lax` (and `Secure` on HTTPS) cookie, which is re-checked against the database on every request. Revoking a link ends every session using it at the next page load.
- Holders get read-only access, no account, and a noindex header.
- Creation, first open, rejection and revocation are logged.

**Audit log** (BATHTUB CEOs → Audit log).
- Records time (UTC), who, action, object and a small JSON detail.
- Append-only: there is no edit or delete API, and uninstalling keeps it unless `BC_CORE_DELETE_DATA` is set.
- Stores no IP addresses or user agents.
- Can be exported to CSV.
- `wp bathtub audit` shows the latest entries.

**Supplier export** (BATHTUB CEOs → Supplier export).
- The adapter interface is `BC_Supplier_Adapter`. The only adapter is **Tapstitch — manual export**, because no Tapstitch connector or public API is available.
- It builds a ZIP with:
  - `products.csv` (one row per variation)
  - `artwork.csv`
  - the separate print-ready SVGs (never the mockups)
  - `MANUAL-STEPS.txt`
- It sends nothing, orders nothing and pays for nothing.
- CSV cells are protected against formula injection.

**Personal data.** The theme collects nothing. The newsletter form still stores nothing. WooCommerce order-attribution cookies are off.

## Deploying (only with founder approval)

There is no deploy script on purpose. When the founder says go:
1. Upload `dist/bathtub-ceos-core.zip`, then `dist/bathtub-ceos-theme.zip`.
2. Run `bathtub setup` and `bathtub import`.
3. Create preview links for reviewers.

Cheapest hosting: any managed WordPress host with PHP 8.1+ that allows plugin uploads. WordPress.com needs a Business or Commerce plan to upload a theme and plugin.

## Known limits / next steps

- **Bag hand-off.** The storefront bag is still local to the browser, even when Ordering is on. Wiring it to the WooCommerce Store API cart (`/wp-json/wc/store/v1/cart/add-item`) is the next step, so Ordering should stay off until it's done.
- **Products are rendered in the browser.** The client renders products from `window.BC_WP`. Single product pages server-render the name, tagline, price and JSON-LD (no `Offer` until ordering is on); the shop has a `<noscript>` list.
- **CEO Studio and CEO Tools** still run entirely in the browser (localStorage).
