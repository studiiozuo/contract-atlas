# Deployment & rollback

Production deployment needs your approval (Phase 10). Nothing has been deployed anywhere: the Shopify store, its theme and DNS are untouched.

## What ships
| Artifact | Contents |
|---|---|
| `dist/per7ection-district.zip` | WordPress theme: PHP shell, server-rendered fallback HTML, and the full app in `/app` (JS, CSS, fonts, Three.js, GSAP, optimized images) |
| `dist/p7-shopify-bridge.zip` | WordPress plugin: live catalog from Shopify (cached), routes, REST `/wp-json/p7/v1/catalog`, settings page |
| `app/` | The same front end as a static site, for any static host or a preview |

Rebuild the zips with `npm run vendor && node tools/build-wp.mjs`, or run the whole pipeline with `python3 pipeline/run_pipeline.py --skip backup`.

## Hosted staging (live now, private)
- **WordPress.com preview:** `agile-soul-bluebird.wpcomstaging.com` (site ID 259805921), on the owner's WordPress.com account. It runs the theme and plugin from this repo (theme built with `node tools/build-wp.mjs --no-avif`, because WordPress.com caps uploads at about 20 MB).
- **Visibility:** private ("Coming Soon"). Only the share link shows the site. The preview is deleted 30 days after its last edit unless it is launched.
- **Verified 2026-12-16:**
  - all routes 200; unknown URLs 404;
  - `/wp-json/p7/v1/catalog` syncs live from Shopify (`stale: false`);
  - e2e `remote` target: 24/27. The 3 phone-emulation tests are stopped by WordPress.com's bot challenge ("Checking your browser…") for headless mobile browsers. The same 3 tests pass on the local WordPress copy.
- **To go live on `www`:** choose a WordPress.com plan (Personal, $48/yr, is the cheapest that keeps uploaded themes and plugins; prices as listed 2026-12-16). Then launch, connect the domain, and do Step 2A below, Shopify side first.

## Requirements
WordPress 6.4+ (tested on **7.2**) and PHP 7.4+ (tested on 8.3). Outbound HTTPS to the Shopify storefront domain must be allowed. No database tables or credentials are needed, and there is no WooCommerce or page builder.

## Step 1: staging (no customer impact)
1. Create a WordPress install on a staging hostname, for example `district.per7ection.us` or your host's staging URL.
2. Upload and activate **p7-shopify-bridge.zip**, then **per7ection-district.zip** (Appearance → Themes → Add New → Upload).
3. Under Settings → Permalinks, choose "Post name" and click **Save**. This flushes the `/products/…`, `/collections/…`, `/showroom` routes.
4. Under Settings → PER7ECTION Bridge, the storefront URL defaults to `https://www.per7ection.us`. Click **Refresh catalog now**; it should report 6 products and 2 collections.
5. Smoke test: `node tests/e2e.mjs wp` after setting `BASE`, or by hand: Home → V2 → product → add size → Checkout. The checkout button lands on **per7ection.us/cart** with the item in the bag.
6. Keep staging **noindex**: Settings → Reading → "Discourage search engines".

While on staging, every purchase still completes on the live Shopify store. Staging only presents.

## Step 2: production cut-over (choose one, after approval)
**A. WordPress becomes `www`, Shopify moves to a subdomain (the full presentation-layer design)**
1. In Shopify Admin → Domains, add `shop.per7ection.us` and make it the primary domain for checkout. Shopify keeps checkout, accounts, orders, order tracking, discounts, Bundler and Postscript running there.
2. In the bridge settings, set the storefront URL to `https://shop.per7ection.us`. All cart, checkout, account, track and policy links follow automatically.
3. Point the `www` DNS record at the WordPress host.
4. URLs are preserved: WordPress serves the same `/products/<handle>` and `/collections/<handle>` paths Shopify used, so existing links and search results keep working.
5. Re-add the Postscript SMS sign-up embed on WordPress if you want sign-up forms there. It needs your Postscript shop ID, which isn't public. SMS order updates keep working from Shopify regardless.

**B. Keep everything on Shopify ($0 hosting alternative)**
The front end is framework-free ES modules and can also be packaged as a Shopify theme section/app block. That avoids paying for WordPress hosting entirely. This hasn't been built yet; ask if you prefer it.

## Caching / performance on the host
- Cache `app/vendor`, `app/fonts` and `app/assets` with `Cache-Control: public, max-age=31536000, immutable`; those file names are content-stable.
- Serve `app/js` and `app/css` with `Cache-Control: no-cache` (revalidate with ETag). ES modules are keyed by URL, so version query strings are deliberately not used on JS.
- Enable Brotli or gzip for `.js`, `.css` and `.json`.
- The bridge caches the Shopify catalog for 300 s (configurable 60–3600) and keeps the last good copy if Shopify is unreachable.

## Rollback
| Situation | Action | Time |
|---|---|---|
| Problem on staging | Deactivate the theme or plugin, or delete the staging site | Instant |
| Problem after cut-over A | Point `www` DNS back to Shopify (`shops.myshopify.com` CNAME) and make `www.per7ection.us` the Shopify primary domain again | DNS TTL (minutes) |
| Theme regression | Re-upload the previous `per7ection-district.zip` (versioned in git) or switch to any other theme. The plugin keeps working. | Instant |
| Shopify data | **Nothing to roll back**: the plugin is read-only and never writes to Shopify. The pre-project snapshot of products, collections, pages and photos is in `backup/2026-12-16/`, with checksums. | — |

Lower the `www` DNS TTL to 300 s a day before cut-over so a rollback propagates quickly.
