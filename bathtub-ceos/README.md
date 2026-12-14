# BATHTUB CEOs — Drop 001 storefront

> **RUN EMPIRES FROM ANYWHERE.** Streetwear for AI-powered solo founders.

This folder holds the BATHTUB CEOs build. It sits on its own inside this repository and does not touch the `contract-atlas` Next.js app.

## Status: Phase One done (visual preview)

| Phase | Scope | Status |
|---|---|---|
| 1 | Visual homepage and storefront, as a local interactive preview | ✅ Done |
| 2 | Product pages, CEO ID card generator, outfit builder, full collection pages | ⏳ Next |
| 3 | Custom WordPress theme and functionality plugin (WooCommerce) | ⏳ |
| 4 | Secure mobile CEO Command Center (admin only) | ⏳ |
| 5 | MCP integrations (Higgsfield campaign, WooCommerce, POD supplier) | ⏳ Needs founder approval: spends credits |
| 6 | End-to-end testing and fixes | ⏳ |

Nothing is deployed to production. Nothing can be bought.

## Run it

```bash
cd bathtub-ceos
npm install
npm run build          # pages (partials → preview/*.html) + Tailwind CSS + GSAP vendor files
npm run serve          # http://localhost:4173
npm run watch:css      # optional, while editing
node scripts/export-artwork.mjs           # print artwork → artwork/drop-001
node scripts/export-woocommerce-csv.mjs   # draft import → woocommerce/
```

## What's in the preview

- **Home** (`preview/index.html`). It covers every section in the brief:
  - Announcement ticker and sticky header
  - Mobile menu and mobile tab bar
  - Hero with simulated, labelled notifications
  - The CEO Uniform swipe rail: front and back mockups, hover/flip, colour swatches, size picker, quick add, wishlist
  - Where's Your Office?: 8 environments, each with its own scene, slogan, recommended fit and add-fit button
  - 1 Human. 100 Agents.: illustrative workforce map
  - Shop the Look: 3 looks with hotspots and add-full-look
  - CEO Tools teaser
  - CEO Culture feed
  - Manifesto, community signup and footer with policy drawers
- **Shop / Drop 001** (`preview/shop.html`): collection banner, plus filters by type and colour, sorting, and hash links (`#tee`, `#hoodie`, `#robe`, `#cap`).
- **CEO Mode**: a switch in the header, tab bar and tools card. It adds lime effects and scanlines, rotates directives, and shows a 100-agent visualisation HUD. The HUD starts minimised on phones.
- **Preview bag and saved items**: drawers with quantity controls. They live in `localStorage` only. Checkout is disabled.

### Honesty rules built into the UI

- Every product is a **Draft · Pre-release**. Supplier status is `unconfirmed`. No "in stock" claims.
- All agent activity, order notifications and workforce maps are labelled **Simulated / Illustrative / Demo**. The real job status belongs to the Command Center (Phase Four).
- Policies are placeholders, marked "Draft — finalise with counsel and supplier".
- The email form validates on the device but sends and stores **nothing**.
- The hero scene shows a smartphone only, with nothing plugged in near water.

## Structure

```
bathtub-ceos/
├── src/
│   ├── styles.css            # design tokens (@theme) + components — Tailwind v4, compiled locally
│   ├── partials/             # header.html, footer.html  (→ header.php / footer.php in Phase 3)
│   └── pages/                # index.html, shop.html
├── preview/                  # BUILT static site (open via npm run serve)
│   └── assets/
│       ├── app.css           # compiled
│       ├── fonts/            # self-hosted woff2: Anton, Space Grotesk, Inter, JetBrains Mono (SIL OFL)
│       ├── vendor/           # GSAP + ScrollTrigger
│       └── js/
│           ├── data.js       # DEMO catalogue, offices, agents, looks, feed
│           ├── mockups.js    # print ARTWORK (separate) + garment MOCKUP renderer
│           ├── scenes.js     # vector editorial scenes (placeholders for campaign photography)
│           └── app.js        # interactions
├── artwork/                  # print-ready artwork per product × colourway (+ manifest.json)
├── woocommerce/              # drop-001-products-draft.csv (WooCommerce importer)
├── design-system/tokens.json # brand tokens
├── docs/screenshots/         # desktop + mobile captures
└── scripts/                  # build-pages, serve, export-artwork, export-woocommerce-csv
```

## Merchandise: Drop 001 "The Office Is Everywhere"

There are 15 draft products: 10 tees at $35, 3 hoodies at $65, 1 robe at $95 and 1 cap at $30. They are defined once in `data.js`. Both the storefront and the exports read from there.

- **Print artwork** is kept apart from the mockups. `artwork/drop-001/<SKU>/<colour>-<chest|back>.svg` holds 66 files, each 3600 px wide, with ink colours chosen per blank.
  - Before production: convert the text to outlines.
  - Resize to the supplier's print area (usually 300 DPI).
  - Confirm embroidery limits for the cap and robe.
- **The WooCommerce CSV** has 15 variable parent products and 197 Colour × Size variations.
  - Every product is set to `Published = 0` (draft) and `In stock? = 0`, so nothing can be bought.
  - Each product carries the meta fields `_bc_supplier_status=unconfirmed` and `_bc_approval_status=draft`.
  - Import it under **Products → Import** in WooCommerce.

## Integration status (checked this session)

| Service | Status | Notes |
|---|---|---|
| Higgsfield MCP | Connected; **not used** | Campaign photo and video generation spends credits. That needs founder approval under the brief's rules. Planned for Phase Five. Real imagery replaces `scenes.js`. |
| WordPress MCP | Connected | It is the **WordPress.com** server: sites, plugins, themes, posts. It can host the Phase Three theme on a WordPress.com Business/Commerce plan. A self-hosted WooCommerce site is the cheaper route and uses the theme and plugin ZIPs instead. |
| Playwright | Used | Local Playwright powered the screenshots and the interaction tests. |
| GitHub | Used via git | The GitHub MCP server failed to connect; plain git push works. |
| Tapstitch | **No connector or MCP available** | Phase Five will add a modular supplier adapter with a manual export workflow (artwork manifest + CSV). No API endpoints were invented. |
| Payments | Not configured | Live payments stay off until gateway credentials and policies exist. Apple Pay and Google Pay depend on the gateway, e.g. WooPayments or Stripe. |

## Testing (Phase One)

Automated Playwright runs on an iPhone 14 profile and on 1440×900 desktop. They cover:

- Quick add with size required
- Colour swatches re-rendering the mockup
- Wishlist
- Office selector, including add-fit
- Look hotspot popover and add-look
- CEO Mode on/off and its persistence
- Bag drawer quantities and subtotal
- Email validation
- Shop filters (type, colour, hash) and sorting

**0 console errors.**

Other checks:
- **Reduced motion:** every animation is disabled.
- **Keyboard:** focus rings, Esc closes layers, arrow keys move the office tabs and product rails.

## Known limitations

- The imagery is original vector illustration standing in for photography. A Higgsfield campaign shoot is pending approval.
- Mockups are flat vector renders, not photographic product mockups.
- No product detail pages yet (Phase Two). Cards link to the shop grid.
- The preview builds the catalogue in JavaScript. The WordPress theme will render it on the server for SEO and add Product structured data.
- Size-guide measurements are placeholders until a supplier blank is chosen.
