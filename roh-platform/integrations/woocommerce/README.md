# WooCommerce integration

**Status:** WooCommerce, the WooCommerce Stripe Gateway and Action Scheduler
could not be installed in the build session (network policy blocked
wordpress.org). `seed-products.php` has passed `php -l` and its
"WooCommerce absent" path was exercised (exits with code 3 and changes
nothing); **the product-creation path has not been run against a real
WooCommerce install.**

## seed-products.php

```bash
php integrations/woocommerce/seed-products.php /path/to/wp-load.php --dry-run
php integrations/woocommerce/seed-products.php /path/to/wp-load.php
# optional: --seed=/other/products.json   (a WordPress root dir also works instead of wp-load.php)
```

- Exits with a clear message (code 3) if `class_exists('WooCommerce')` is false.
- Creates categories `t-shirts`, `hoodies`, `sweatpants`, `tracksuits`,
  `complete-heritage-sets`; global attribute `pa_size` with S, M, L, XL, 2XL, 3XL.
- Creates the 20 variable products from `data/seed/products.json` as
  **drafts**, 6 size variations each. Prices converted from minor units
  (`4500` → `45.00`).
- Meta on parent and variations: `_roh_expedition_id`,
  `_roh_production_cost` (estimate; bundles = sum of component estimates,
  SET 5200, FULL 6600), `_roh_cost_is_estimate = 1`. Parent also gets
  `_roh_collection_slug`, `_roh_color_status`, and for SET/FULL
  `_roh_bundle_components` = component **parent** SKUs, e.g.
  `["ROH-001-HOOD-BLK","ROH-001-PANT-BLK"]`.
- Idempotent by SKU (`wc_get_product_id_by_sku`): existing parents and
  variations are skipped, missing variations are added. Existing products
  are **not** modified — edit them in wp-admin.
- Prints a summary; calls `roh_audit()` if the engine is active.

## Bundle inventory (SET / FULL)

Implemented by the engine (`ROH\Engine\Bundle_Inventory`,
`wordpress/plugins/roh-expedition-engine/includes/class-bundle-inventory.php`):

- Bundle variations **do not manage their own stock** (the seeder sets
  `manage_stock = false` on them). Each bundle variation consumes one unit
  of the **same size** variation of every component:
  `ROH-001-SET-BLK-M` → `ROH-001-HOOD-BLK-M` + `ROH-001-PANT-BLK-M`.
- Availability = minimum stock across the component variations; the cart
  validates combined demand (a hoodie and a set in one cart both draw on
  `ROH-001-HOOD-BLK-M`).
- On order stock reduction/restoration, component stock moves accordingly.
- **Ledger:** the bundle line is recorded **once**, attributed to its
  expedition at the bundle price and the bundle production cost. Component
  stock movements never create ledger rows or extra supporter counts.
- Hook names must be verified against the installed WooCommerce version.

## Stripe setup (staging)

1. Install **WooCommerce Stripe Gateway** (official, slug
   `woocommerce-gateway-stripe`).
2. WooCommerce → Settings → Payments → Stripe: connect the owner's Stripe
   account in **test mode**; test keys only on staging (`.env.example` has
   placeholders; keys are entered in wp-admin, never committed).
3. Enable **Apple Pay / Google Pay** (Payment Request / Express Checkout
   buttons). Apple Pay needs domain verification for each domain.
4. Configure the gateway's own webhook endpoint (shown in its settings) in
   the Stripe dashboard. The gateway records the fee on orders
   (`_stripe_fee`), which the engine uses instead of the fee estimate.
5. ROH settlement is separate: your reconciliation job posts signed events to
   `/wp-json/roh/v1/webhooks/settlement` (see `docs/FINANCIAL_MODEL.md` §4).
6. Test cards: successful payment, 3-D Secure, decline, dispute. Verify
   ledger rows after each (`GET /wp-json/roh/v1/admin/ledger`).
7. Tax: configure WooCommerce tax for the operating jurisdiction with an
   accountant; tax is excluded from all ROH contribution figures.
8. Live keys only after the go-live gates in `docs/DEPLOYMENT.md` §6.

## Order meta used by the engine

| Meta | Set by | Meaning |
|---|---|---|
| `_stripe_fee` | Stripe gateway | actual fee (major units) |
| `_roh_shipping_actual` | ops (admin) | actual label cost, minor units |
| `_roh_fulfillment_actual` | ops (admin) | actual pick/pack cost, minor units |
| `_roh_shipped` | ops / status | fulfilled flag |
| `_roh_chargeback`, `_roh_chargeback_fee` | dispute handling | chargeback state and fee |
| line `_roh_expedition_id`, `_roh_unit_cost`, `_roh_cost_is_estimate` | engine at checkout | snapshot of product meta |
