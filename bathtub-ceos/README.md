# BATHTUB CEOs — Drop 001 storefront

> **RUN EMPIRES FROM ANYWHERE.** Streetwear for AI-powered solo founders.

This folder holds the BATHTUB CEOs build. It sits on its own inside this repository and does not touch the `contract-atlas` Next.js app.

## Status: Phase Three done (WordPress theme + core plugin, tested locally, not deployed)

| Phase | Scope | Status |
|---|---|---|
| 1 | Visual homepage and storefront, as a local interactive preview | ✅ Done |
| 2 | Product pages, outfit builder, full collection pages | ✅ Done |
| 3 | Custom WordPress theme and functionality plugin (WooCommerce) | ✅ Done (local) |
| 4 | Secure mobile CEO Command Center (admin only) | ⏳ Next |
| 5 | MCP integrations (Higgsfield campaign, WooCommerce, POD supplier) | 🟡 Higgsfield imagery done (founder-approved spend); WooCommerce and POD pending |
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
- **CEO Mode**: a switch in the header, tab bar and tools card. It adds violet glow effects and scanlines, rotates directives, and shows a 100-agent visualisation HUD. The HUD starts minimised on phones.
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
│   └── pages/                # index, shop, product, tools, studio
├── preview/                  # BUILT static site (open via npm run serve)
│   └── assets/
│       ├── app.css           # compiled
│       ├── fonts/            # Tub Type woff2 (Unbounded, Instrument Serif, Geist, Geist Mono) + artwork fonts (Anton, Space Grotesk, JetBrains Mono), all SIL OFL
│       ├── vendor/           # GSAP + ScrollTrigger
│       └── js/
│           ├── data.js       # DEMO catalogue, offices, agents, looks, feed
│           ├── mockups.js    # print ARTWORK (separate) + garment MOCKUP renderer
│           ├── scenes.js     # vector editorial scenes (placeholders for campaign photography)
│           ├── app.js        # interactions (exposes BC_SHOP bag/wishlist API)
│           ├── studio.js     # CEO Studio brand lab
│           └── pages.js      # product detail page, outfit builder
├── artwork/                  # print-ready artwork per product × colourway (+ manifest.json)
├── woocommerce/              # drop-001-products-draft.csv (WooCommerce importer)
├── wordpress/                # Phase 3: theme + core plugin + docker-compose (see wordpress/README.md)
├── design-system/tokens.json # brand tokens
├── docs/screenshots/         # desktop + mobile captures
└── scripts/                  # build-pages, build-theme, package-wp, serve, export-artwork, export-woocommerce-csv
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

## Phase 1.5: 3D, motion and Higgsfield imagery

- **New logo.** Three concepts were generated with Higgsfield (`higgsfield/raw/logo-{a,b,c}.png`). Concept B, the porcelain clawfoot tub with a lime ball-tipped crown, was selected. It is redrawn as an SVG symbol (`#i-mark`) and as an extruded three.js mark (`assets/js/logo3d.js`): chrome tub, lime crown, orbiting foam bubbles, pointer and gyro tilt.
- **3D / motion** (`assets/js/motion.js`), all progressive enhancement:
  - a one-time 3D intro, skippable;
  - Lenis smooth scroll;
  - a lime page-transition curtain;
  - kinetic 3D headline reveals;
  - scroll-velocity ticker and progress bar;
  - custom cursor with "Flip"/"Drag" labels;
  - magnetic CTAs;
  - pointer 3D tilt with glare on product cards;
  - a real rotateY front/back card flip;
  - hero depth parallax.

  `prefers-reduced-motion` disables all of it. Touch devices get only the touch-safe parts.
- **Imagery.** 52 Higgsfield renders:
  - the hero photo and hero video loop;
  - 8 office environments;
  - 3 lookbook shots;
  - 7 editorial feed images;
  - 30 product mockups: front and back for all 15 products.

  Mockups were made image-to-image from our own vector mockups, so print text and placement match the separate artwork files.
- **Pipeline.** Raw 2k PNGs go in `higgsfield/raw/` (git-ignored; the originals stay in the Higgsfield library). Run `npm run images` to compress them into `preview/assets/img/*.webp` and regenerate `assets/js/images.js`. Any slot without a photo falls back to the vector art automatically.
- **Safety and honesty.**
  - The hero and bathtub shots use a fully clothed founder in a *dry, empty* tub with a phone only: nothing near water.
  - Campaign images are captioned "AI-generated".
  - Mockup alt text says "AI-rendered draft mockup".

## Phase 1.6: Gen Z refresh (light theme, new mascot logo)

Founder feedback: the crown logo felt boring and the site felt too dark and edgy.

- **Logo, no crown.** Three Gen Z concepts were generated (`higgsfield/raw/logo-gz-{a,b,c}.png`).
  - **Primary:** concept A, a smiling bathtub mascot in sunglasses holding a phone, with aqua bubbles and sunshine feet. It is used as a sticker (`assets/img/logo.webp`) in About.
  - It is also redrawn as the `#i-mark` SVG in the header and the page curtain.
  - In 3D it is a glossy vinyl-toy extrusion with per-part materials (`logo3d.js`).
  - **Secondary:** concept B, the bubble-letter wordmark (`assets/img/wordmark.webp`), used in the footer.
- **Palette.** The old palette is replaced by a light, playful one.
  - Warm cream canvas `#FFF8F1` and deep grape ink `#1D1338`.
  - Electric violet `#6C4DFF` for actions.
  - Bubblegum `#FF5FA8`, sunshine `#FFD84D` and aqua `#4FD8E8` as accents. The ticker is sunshine and the community panel is bubblegum.
  - Tailwind tokens were renamed to their roles: `canvas`, `fg`, `pop`, `muted`, `surf-*`, `bubble`, `sun`, `aqua`.
  - Text contrast: ink on cream is 16.6:1 and violet on cream is 4.8:1.
  - Garment colour ids (obsidian, porcelain, lime…) are product data and are unchanged.
- **Type.** Display type is now Bricolage Grotesque ExtraBold in sentence case (SIL OFL, self-hosted) instead of Anton all-caps.
- **Photography.** 15 campaign images were re-shot in bright daylight pastel sets: hero, 6 offices, 3 looks and 5 feed images (30 credits).
  - The night versions are kept in `higgsfield/raw/night/`.
  - The dark hero video loop was retired, so the hero is now the still photo.

## Phase 1.7: AI logo and CEO Studio

**Logo.** The mascot read as childish, so four modern, AI-themed directions were generated (`higgsfield/raw/logo-ai-{a,b,c,d}.png`, about 5 credits). The founder picked concept C, the circuit-bubble bathtub.
- It is rebuilt as exact vector geometry in `scripts/build-logo.py` (requires shapely). The script writes `brand/logo/mark.svg`, `mark-white.svg` and `lockup.svg`, plus `paths.json`.
- The same paths drive the header symbols, the favicon, the page curtain, the badge print layout and the 3D logo (`logo3d.js`). In 3D, the ink tub is extruded and the violet node bubbles float.
- The mascot sticker and the bubble wordmark are retired.

**CEO Studio** (`studio.html`, `assets/js/studio.js`) is a four-step brand lab. The homepage teaser links to it and has its own slogan spinner.
1. **Vibe check.** Swipe a deck of brand lines by drag, buttons or ← →. Swipes train a five-tone Brand DNA (savage, soft-life, techy, luxe, absurd) and reveal a brand archetype.
2. **Slogan machine.** Remixes a BATHTUB CEOs phrase bank, weighted by the DNA, with an optional keyword ("I don't do meetings. I do candles."). Results appear with a scramble effect. It is a deterministic in-browser remixer, not an AI service.
3. **Drop designer.** Live tee, hoodie or cap mockup using the existing mockup engine, with four print styles (poster, terminal, badge, minimal), five blanks and front/back. You can:
   - download the **separate print-ready SVG**;
   - copy a **Higgsfield mockup prompt** (copied only, never run automatically).

   The suggested retail price is labelled as an estimate.
4. **Pitch board.** Pinned concepts with hype votes, **founder Approve/Revoke**, an **audit log** of every pin, approval and export, and a JSON brief export.

Everything persists in `localStorage` only. Nothing is published, priced or sent anywhere.

## Phase 2: product pages and CEO Tools

**Product pages** (`product.html?id=<product-id>`, optional `&color=`). Every card title, office fit and "pairs well with" card links here.
- Large front/back gallery with thumbnails, a flip button and click-to-zoom that follows the pointer.
- Colour (updates the URL), size, quantity, add to preview bag, save to wishlist, and a sticky add bar on mobile.
- Status is always visible: *Pre-release · Draft*, *Supplier unconfirmed*, SKU, and a notice that the piece is not manufactured or in stock.
- Price is labelled *planned retail · may change before approval*. Fabric targets and the size guide are labelled estimates.
- "Pairs well with" picks the same artwork first, then pieces from the same office fit.
- Unknown ids show a friendly not-found state.

**CEO Tools** (a tabbed hub on the home page under the hero, also on `tools.html`; the header "CEO Tools" link opens it). Tabs: Outfit builder, CEO Mode, Slogan machine and, for the founder only, Radar. The Founder ID card generator was removed at the founder's request.
1. **Outfit builder.** Cycle head / top / layer slots through the drop (or leave head and layer empty) with per-piece colourways. It shows a live layered flat-lay and a running total. You can:
   - shuffle, or match one of the eight offices;
   - pick a size, then add the full fit to the bag (the robe and cap map to their own sizes);
   - save up to six fits on this device.

Tested with Playwright on desktop and iPhone 13: size-required guard, colour and URL sync, quantity, wishlist, related products, 404 state, outfit stepping, office matching, save and add-fit, sticky bar and no horizontal overflow. **0 console errors.**

## Phase 3: WordPress theme and core plugin

Full details are in **[wordpress/README.md](wordpress/README.md)**.

- **Theme** (`wordpress/themes/bathtub-ceos`). `npm run build:theme` generates it from the same `src/` pages and partials as the preview.
  - Scripts are enqueued in the same order as the preview, and three.js loads through the Script Modules import map.
  - WooCommerce products reach the front end as `window.BC_WP`, in the preview's data shape. `data.js` switches to it automatically, so every feature works unchanged: shop, product pages, tools and Studio.
- **Core plugin** (`wordpress/plugins/bathtub-ceos-core`).
  - Products stay drafts until the founder ticks the approval checklist. Every other publish route is blocked and logged.
  - Price changes on live products become approval requests.
  - Three founder-only launch switches (site public, ordering, payments), each with preconditions.
  - A coming-soon page for visitors until launch.
  - Secure, revocable preview links (hashed tokens, HttpOnly cookies).
  - An append-only audit log with CSV export.
  - A Tapstitch **manual** export ZIP (no API exists, so nothing is sent).
  - WP-CLI `wp bathtub setup|import|status|audit`. There is deliberately no approve or launch command.
- **Local test** (Docker: WordPress 7.2, WooCommerce 11.3.2, PHP 8.3):
  - Import of 15 drafts and 197 variations.
  - The founder sees drafts; visitors see coming-soon.
  - An incomplete checklist is refused; a full checklist publishes.
  - Three bypass routes are blocked.
  - A live price change becomes a request, and approving it applies the price.
  - A preview link grants access, and revoking it removes access (reusing it returns 403).
  - Supplier ZIP and audit CSV downloads work.
  - Mobile has no overflow.
  - No console errors from the site (the only errors are blocked gravatar avatar requests).
- **Not deployed.** `npm run package:wp` produces upload ZIPs for when the founder approves a host.

## Phase 3.5: Rising Bubble logo, Tub Type and kinetic 3D

Founder feedback: the logo was still too big and busy; the site should feel more dynamic and 3D, with its own typography.

- **Logo: Rising Bubble (v4).** The circuit-bubble tub is reduced to three shapes on a 64-unit grid: a superellipse tub, one rising violet bubble (the idea, the AI node, the CEO's head above water) and a small pink bead. `scripts/build-logo.py` (Python + fontTools) generates every file from one set of numbers: `brand/logo/{mark,mark-white,mark-mono,lockup,lockup-white}.svg`, `geometry.json`, `preview/favicon.svg` and the `#i-mark` / `#i-glyph` header symbols. The lockup wordmark is converted to outlines, so it needs no webfont. The header mark shrank from 34 px to 26 px (mobile) / 30 px (desktop), and the wordmark is now a compact 15–16 px line.
- **Tub Type.** The theme has its own type system, built by `scripts/build-type.py` (fontTools subsetting and variable-axis clamping):

  | Role | Family (source) | Use |
  |---|---|---|
  | Tub Display | Unbounded, variable 300–800 | Headlines |
    | Tub Sans | Geist, variable | Body and UI |
  | Tub Mono | Geist Mono, variable | Status labels, data, ticker |

  It also generates a fluid modular scale (`--step-n2` … `--step-8`, 16 px × 1.2 on phones → 18 px × 1.333 on desktop) in `src/type.css`. Site fonts went from 263 KB to 107 KB. The merch artwork keeps its own fonts (Anton, Space Grotesk, JetBrains Mono), separate from site typography.
- **Kinetic type.** Headlines are split into letters (with an `aria-label` holding the full text for screen readers). Each letter's weight follows the pointer on desktop and the finger on phones like a lens, a weight wave sweeps through each headline as it arrives, and the hero headline thins out as you scroll past it. Serif accents stay still.
- **3D tub.** `logo3d.js` lathes the same superellipse into an oval glossy tub with an iridescent water surface, the violet bubble and the pink bead. Soap bubbles rise out of the water. Tap a bubble to pop it, or tap the big bubble to send it bobbing. It tilts with the pointer on desktop and with the phone on mobile (iOS asks for motion access only after a tap). It pauses off-screen and in hidden tabs, caps pixel ratio on phones, and draws a single still frame under reduced motion.
- **Checked.** No horizontal overflow on all five pages at 320 px and 1280 px, no console errors, PHP lint clean on the regenerated theme templates, and the earlier interaction suites (shop, studio, product/tools) still pass.
- **WordPress.com.** The WordPress MCP is connected, but the account has no BATHTUB CEOs site. Uploading a custom theme and plugin requires a WordPress.com plan with plugin and theme uploads (the Business/Creator tier), so nothing was created or deployed: that is a purchase and a production deploy, and both need founder approval.

## Phase 3.6: Boardroom makeover (bold logo, liquid cursor, immersive UI)

Founder feedback: make the header logo bold and easy to read, make the site look less feminine, animate the logo, and give it a smooth, immersive feel with an animated desktop cursor.

- **Palette, "Boardroom".** Bone canvas `#F2F1EC`, carbon ink `#0C0D10`, electric cobalt `#2E5BFF`, a volt ticker `#D4FF3A`, and signal orange `#FF5A1F` used sparingly. Pink, lilac and cream surfaces are gone. Contrast: ink on canvas 17.2:1, cobalt on canvas 4.6:1, muted text 5.6:1.
- **Type.** Headlines are Tub Display at weight 700. Accent phrases use the same bold face in cobalt, and "from" in the hero is hollow, outlined type. The serif-italic accent is removed (Tub Type is now three families). Headlines auto-fit so no word is ever wider than a phone screen.
- **Logo.** The wordmark is **BATHTUB CEOs** in Unbounded ExtraBold capitals at 16 px (mobile) / 18 px (desktop), with "CEOs" in cobalt. The mark is carbon tub, cobalt bubble, orange bead. It is drawn inline and animated: the tub settles, the bubble and bead rise out of it and keep floating, and the letters slide in. On hover the bubble hops, the tub tips and the letters wave. The page-transition curtain is a carbon panel where the mark blows a bubble.
- **Photography.** `scripts/optimize-images.py` now applies a "Boardroom grade" to campaign photos. Pink and magenta walls, tiles and backdrops fade to cool concrete grey, while skin, lips and small details keep their colour, and a gentle contrast curve is added. Pink content dropped from 34–61% to under 5% on the pinkest images. The Higgsfield originals in `higgsfield/raw/` are untouched, and product mockups are not graded.
- **Liquid cursor (desktop only).**
  - Inverts whatever is beneath it and stretches with speed.
  - Wraps itself around buttons, icon buttons, nav links and the logo.
  - Becomes a cobalt "View" bubble over products, "Drag" over rails and "Pop" over the 3D tub, and an I-beam over text fields.
  - Leaves a light bubble trail and bursts into bubbles on click.
- **Immersive layer.**
  - Buttons fill from the exact point the cursor enters.
  - A soft cobalt spotlight follows the pointer.
  - The "1 human. 100 agents." section is now a carbon band with a cursor-tracked glow.
  - The hero frame eases back as you scroll.
  - The office stage reveals with a clip-path wipe.
  - The 3D tub is recoloured carbon, cobalt and orange.
  - Under reduced motion, all of it is off.
- **Checked.** No sideways scroll on any page at 320–1440 px. No console errors, including with reduced motion. The shop, studio and product/tools interaction suites pass, and cursor states were verified in a desktop browser.

**Wordmark update (Phase 3.6b).** The wordmark moved off Unbounded, whose rounded letters read as "wavy", to **Tub Brand**: Geist Black (900), a straight-sided grotesk subset to 12.6 KB. It is used only for the wordmark.

Its motion:
- Letters rise out of a one-line mask on load.
- On hover, and once every 7 s while idle, each letter rolls straight up to an identical copy. A text-shadow duplicate makes the roll seamless, and no letter leaves its baseline.
- A cobalt bar swipes under "CEOs" and clears.
- The lockup SVGs are regenerated in the same face.

## Phase 3.7: Bathtub Radar (investor opportunities + similar services)

`radar.html` (linked from CEO Tools) is a founder dashboard. A real Python scan of public SEC filings feeds it, and every source shows its true status. It never contacts anyone. Government contracts are deliberately out of scope.

**What's on the dashboard**
- **Radar scope.** Three sectors: your scored leads (closer = better fit), new venture funds (closer = filed more recently) and similar brands (closer = more similar). Tap a blip for details. The sweep is decoration; the data is a snapshot of the last scan.
- **KPI tiles** and a **"New since last scan"** panel. On the first scan there's nothing to compare against, so it shows the latest filings and says so.
- **Investor opportunities.**
  - *New venture funds:* VC funds that filed SEC Form D in the last 60 days, with target size, amount closed, state and the EDGAR filing. Single-deal SPVs are hidden by default. Funds are **unscored**, because a Form D doesn't say what a fund invests in.
  - *Your scored leads:* organisations you've checked, from `inputs/investors.csv`, ranked by a 0–100 fit estimate with a visible breakdown. A pipeline dropdown (saved on this device only) tracks each one. Outreach stays a founder decision.
- **Similar services feed.** Apparel and streetwear brands that raised through crowdfunding (Form C) or private rounds (Form D), plus any you add in `inputs/similar.csv`. Each shows date, channel, website, funding portal, raise target, last-year revenue and staff as filed, the phrases that matched, and a similarity estimate. Sort by newest or most similar. Competitor price tracking was removed at the founder's request.
- **Scan log.** Each source's real status (Live / No rows yet / Blocked / Needs setup / Error) and how to switch it on.

**Pipeline (`scripts/radar/`, Python standard library only)**

| Source | How | Status |
|---|---|---|
| SEC EDGAR latest filings (Form D & C) | Latest-filings Atom feed (about 2–3 days) + each filing's `primary_doc.xml`. VC funds come from Form D's fund type; similar brands are matched on phrases. | **Live** |
| SEC EDGAR full-text search (Form C, 2 years) | `efts.sec.gov` phrase search: core phrases (streetwear, apparel brand, clothing line…) must match; adjacent phrases only add score. Newest Form C read for company facts. | **Live** |
| `inputs/investors.csv` | Manual: organisations you verified, with source link and date | Empty template |
| `inputs/similar.csv` | Manual: brands you spotted off-EDGAR | Empty template |

SEC requires a declared contact in the User-Agent. The scan reads it from `RADAR_CONTACT` (set on this cloud environment for future sessions). Requests are throttled, and people named in filings are never stored.

Commands:
- `npm run radar` scans and writes `preview/assets/data/radar.json`. A rolling store in `scripts/radar/history/` (gitignored) remembers what was seen, so the next scan can mark what's new.
- `npm run radar:demo` writes `radar.demo.json`: fictional names ending "(demo)" on `.example` sites, scored by the same code.
- `npm run radar:status` prints each source's status.

**Scores (estimates, shown with their working)**
- **Investor fit.** Stage 30; cheque 25 (full marks when the range covers 10–25% of the round); focus 30 (core tags apparel/streetwear/DTC count double); geography 5; warm intro 10. High fit is 80+. Leads checked more than 180 days ago are flagged to re-verify.
- **Similarity.** 45 for any core phrase, +15 per further core phrase, +20 per adjacent phrase, capped at 100. Filing facts (amounts, dates, websites) are as filed, not estimates.

**WordPress.** The core plugin adds **BATHTUB CEOs → Radar**, a read-only screen for administrators (`manage_options`). Load a scan with `wp bathtub radar-import <radar.json>`. It is validated (schema 2), stored in a non-autoloaded option (not in public uploads), and recorded in the audit log. Radar data and its script are never copied into the public theme.

**Checked**
- Live SEC scan: 34 new VC funds and 11 similar brands, with links resolving to EDGAR.
- A hostile CSV row (HTML injection and a `javascript:` link) renders as text and never executes.
- Dashboard tested on desktop and iPhone widths: no errors, no sideways scroll.
- PHP admin screen rendered in a stub harness for the live and demo scans; it rejects old or foreign files.

## Phase 3.8: Agent Floor and the Season 1 player

**Agent Floor (CEO Mode).** Turning on CEO Mode opens a panel of agents, one per real engine (Dispatch, Stylist, Copywriter, Scout, Catalog Clerk). An agent lights up only when its engine reports a real event. `scripts/agents/build_agents.py` describes the agents from the repo and git history and draws their avatars; `.github/workflows/bathtub-agents.yml` checks and builds them on every push. Scout (Radar) is founder-only and never ships in public theme files.

**Season 1 player.** A phone-shaped player sits directly below the menu on the home page: 11 episodes, unlocked by a Season pass. Only the free campaign clip ("Night shift", not an episode) plays without a pass.

How the lock works (WordPress, `includes/class-episodes.php`):
- **Adding episodes:** BATHTUB CEOs → Episodes. Add a title, summary, length, poster (media ID) and video file for each episode. Video files go in a private folder (`wp-content/uploads/bc-episodes-private`, or `BC_EPISODES_DIR` in `wp-config.php`, ideally outside the web root), never in the media library.
- **On nginx:** also deny that folder, e.g. `location ^~ /wp-content/uploads/bc-episodes-private/ { deny all; }`. Apache uses the `.htaccess` file the plugin writes.

### Fan unlocks (crowdfunding)

Each locked episode card shows a **merch gauge** under the episode name (units sold of the products linked to that episode, out of 240). Under the card, a **Chip in** button carries its own **donations gauge** (money paid into that episode's chip-in product), with a hovering **See merch** tag above it. The episode unlocks for everyone, guests included, when either goal is reached.

- **Goals:** 240 units by default; the chip-in goal is off until you set an amount. Set both under BATHTUB CEOs → Episodes → Fan unlocks, along with the merch product IDs for each episode.
- **Real counts only:** paid orders (processing or completed), minus refunds, recounted on every order status change or refund and with the "Recount now" button. Nothing is estimated.
- **Unlocks stay:** a goal reached is written to the audit log (`episodes.fan_unlocked`). A later refund doesn't take the episode away; only you can re-lock it, which is audited too.
- **Copy:** the site says each episode "unlocks per 240 episode merch sales or donation reached". "See merch" is a hovering tag; "Chip in" is a button with its own gauge.
- **Chip-in products** are created as drafts with no price ("Create draft"). They are virtual, so they don't need a supplier, but they go on sale only once you price and publish them and switch on ordering and payments. They are payments to the business, not tax-deductible donations, and the storefront says so.
- **Merch** stays unsellable until its supplier is validated, so the merch gauge stays at the real count (0) until then.
- **The static preview** shows real zeros. Its "Demo the fill" button fills the gauges with made-up numbers, labelled "Demo · not real numbers", and is hidden on WordPress.
- **The Season pass:** "Create the Season 1 pass as a draft" makes a virtual WooCommerce product with no price. It goes on sale only after you set a price, approve and publish it, and switch on ordering and payments.
- **Who can watch:** a viewer can watch an episode only if it is marked free, if they are an administrator, or if their account bought the pass. The check runs on every request, so a removed purchase locks again.
- **How videos are served:** the public list (`/wp-json/bc/v1/episodes`) never contains a video address. Viewers allowed to watch get a signed link that is tied to their account and expires after 15 minutes. It is served with byte ranges, so phones can seek.
- **Audit log:** uploads, saves and pass creation are all recorded.

The static preview has no payments, so every episode there stays locked.

## Integration status (checked this session)

| Service | Status | Notes |
|---|---|---|
| Higgsfield MCP | **Used** (founder topped up credits and asked for it) | GPT Image 2.6 (high, 2k) for the logo, campaign and mockups, plus Seedance 2.5 for the hero loop. About 140 credits in Phase 1.5 and about 37 in Phase 1.6 and about 5 in Phase 1.7. See *Higgsfield assets* below. |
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

- Photos are AI-generated (Higgsfield), not a real shoot. Every photo is labelled as such in the UI. Product mockups are only photographed in each product's first colourway; other colourways fall back to the vector mockup.
- Image-to-image mockups reproduce the artwork closely, but print files remain the source of truth (`artwork/`). Mockups are never sent to a supplier.
- Mockups are flat vector renders, not photographic product mockups.
- Product pages are rendered client-side from `?id=`. The WordPress theme will serve real product URLs (`/product/<slug>/`).
- The preview builds the catalogue in JavaScript. The WordPress theme will render it on the server for SEO and add Product structured data.
- Size-guide measurements and fabric weights on product pages are labelled estimates until a supplier blank is chosen.
