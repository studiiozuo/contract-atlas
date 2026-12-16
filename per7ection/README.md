# PER7ECTION District — immersive 3D storefront

A redesign of https://www.per7ection.us/ as a night-time concrete flagship store. It is built with Three.js and GSAP and runs as a custom WordPress theme. **Shopify remains the commerce backend.** Cart lines are handed to Shopify's own cart and checkout, so Shop Pay, discount codes, the Bundler set offer, accounts and order tracking keep working unchanged.

Additional spend: **$0**. Nothing has been deployed to production; see `docs/DEPLOY.md`.

## What's here
| Path | What |
|---|---|
| `app/` | The front end: vanilla ES modules with no build step. It can run as a static site with hash routing, or inside the WordPress theme with path routing. |
| `app/js/three/` | Procedural storefront and showroom scenes, quality tiers (`off`, `low`, `high`) and a frame-rate governor |
| `app/js/views/` | Home, collection, product, showroom, info pages and 404 |
| `wp/per7ection-district/` | WordPress theme: PHP shell, per-route titles and meta, and server-rendered HTML that works without JavaScript |
| `wp/p7-shopify-bridge/` | WordPress plugin: reads the Shopify storefront catalog (cached), adds `/products` and `/collections` routes, a REST endpoint and a settings page. It holds no credentials. |
| `pipeline/` | Python and Node asset pipeline: backup, image optimisation, procedural textures, brand marks, renders, link check and perf report |
| `project.manifest.json` | The six agents, their file ownership and task dependencies. `pipeline/run_pipeline.py` runs the tasks in dependency order. |
| `tests/` | Playwright e2e and axe tests (26 checks) and Lighthouse lab runs |
| `backup/<date>/` | Read-only snapshot of the live store taken before any work: catalog JSON, 20 HTML pages and photo checksums |
| `docs/` | Audit, creative direction, MCP and cost decisions, deploy and rollback, licences, test results |

## Rebuild from a fresh clone
The GitHub repo is public, so the brand's photography and everything derived from it is **not committed**: optimised images, 3D textures, the logo and emblem, and the renders. Recreate them from the live store with:
```bash
cd per7ection
npm install
python3 -m pip install pillow numpy
python3 pipeline/run_pipeline.py     # backup → assets → marks → vendor → serve → renders → build-wp → tests
```
Chromium is needed for the renders and tests. Set `CHROME_PATH` for Lighthouse if it isn't on the default path.

## Run locally
```bash
npm run vendor && npm run serve      # http://localhost:4173  (?3d=off|low|high to force a 3D tier)
npm test                             # e2e + accessibility against the static build
node tools/build-wp.mjs              # dist/per7ection-district.zip + dist/p7-shopify-bridge.zip
```

## Guardrails
- Products, prices, sizes and availability come only from Shopify. Nothing is invented.
- The 3D view is optional and skippable. Visitors get static renders instead when they have reduced motion or save-data turned on, have no WebGL or only software WebGL, or press the footer 3D toggle.
- Normal shopping navigation (header, mobile tab bar, cart, footer) is on every page.
- No AI-generated people or garments. See `docs/03-mcp-and-cost.md`.
