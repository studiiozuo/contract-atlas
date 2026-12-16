# Test results — measured 2026-12-16

Every figure below was measured in this sandbox. **None of these are field (real-user) Core Web Vitals.** The environment:
- headless Chromium;
- **CPU-emulated WebGL (SwiftShader)**, with no GPU;
- Lighthouse's simulated throttling (mobile preset: slow 4G and a 4× CPU slowdown);
- local servers: static `node tools/serve.mjs` and WordPress 7.2 on `php -S`.

Re-measure on the staging host, then confirm with CrUX or Search Console after launch.

Raw files are in `docs/test-results/`:
- `e2e-static.json`, `e2e-wp.json`
- `lighthouse-<target>-<preset>-<route>.json`
- `links.json`, `perf.json`

## End-to-end and accessibility (Playwright with axe-core 4.14)
| Target | Result |
|---|---|
| Static build (hash routes) | **27 / 27 passed** |
| WordPress 7.2 with theme and bridge plugin (path routes) | **27 / 27 passed** |

What the suites cover:
- The entrance can be skipped and there is no forced intro.
- The 3D view is deferred, and the static poster shows first.
- The colourway accent changes.
- Collection colourway filter, and quick-add with real availability.
- PDP: price, sizes and availability match Shopify; gallery, zoom and size chart work; colourway links work.
- Cart drawer, persistence and quantity changes.
- **Shopify accepts the checkout permalink** (302 to `per7ection.us/cart`).
- Showroom: hotspots are keyboard-accessible and open the real product panel.
- 3D-off, software-GL and reduced-motion fallbacks.
- iPhone 13: tab bar and no horizontal overflow. Sticky buy bar. Pixel 7 touch.
- **axe WCAG 2.1 AA finds zero violations** on home, collection, product, showroom and about.
- No uncaught JavaScript errors.

Tests that exercise the 3D scenes force them on with `?3d=high` or `?3d=low`. Without that, the app correctly refuses CPU-emulated WebGL.

## Lighthouse lab results
Default experience: the auto-detected 3D tier. This sandbox has no GPU, so that tier resolved to the static renders here.

| Route | Target | Perf (mobile / desktop) | A11y | Best practices | SEO | LCP mobile | LCP desktop | CLS (worst) | TBT mobile |
|---|---|---|---|---|---|---|---|---|---|
| Home | WP | 94 / 100 | 100 | 100 | 66* | 2.85 s | 0.60 s | 0.005 | 50 ms |
| Collection (V2) | WP | 81 / 99 | 100 | 100 | 66* | 4.65 s | 0.86 s | 0.005 | 0 ms |
| Product (V2 hoodie) | WP | 89 / 99 | 100 | 100 | 66* | 3.30 s | 0.78 s | 0.005 | 0 ms |
| Home | static | 93 / 100 | 100 | 100 | 100 | 3.00 s | 0.63 s | 0.004 | 0 ms |
| Collection (V2) | static | 85 / 100 | 100 | 100 | 100 | 4.13 s | 0.78 s | 0.001 | 0 ms |
| Product (V2 hoodie) | static | 85 / 100 | 100 | 100 | 100 | 4.07 s | 0.64 s | 0.004 | 0 ms |

\* WordPress SEO 66 comes from the single failing audit `is-crawlable`. Staging deliberately sets `noindex` ("Discourage search engines"). The static build, which has the same markup without noindex, scores 100.

### 3D storefront forced on (`?3d=low`, software GL, worst case)
| Target | Perf (mobile / desktop) | TBT mobile | TBT desktop |
|---|---|---|---|
| WP | 35 / 66 | 30.1 s | 14.7 s |
| static | 54 / 66 | 29.7 s | 13.1 s |

These numbers come from rendering WebGL on the CPU. A real phone or desktop GPU doesn't create these main-thread tasks, but **this sandbox couldn't measure that, so no GPU figure is claimed.** This measurement is why the app now detects software renderers (SwiftShader, llvmpipe, Microsoft Basic Render) and serves the static renders to them.

## Against the brief's targets
| Target | Status |
|---|---|
| Lighthouse accessibility > 90 | **Met in lab:** 100 on all 16 runs, and axe AA is clean. |
| CLS < 0.1 | **Met in lab:** worst case 0.005, down from 1.0 before the shell fix. |
| LCP < 2.5 s | **Met on desktop:** 0.6–0.9 s. **Not met on simulated mobile:** 2.85–4.65 s. |
| INP < 200 ms | **Not measurable in the lab**, because INP is a field metric. Its lab proxy, TBT, is 0–50 ms with the default experience. Check CrUX after launch. |

### Why mobile LCP is above target, and the next fixes
The LCP image is small: 13 KB for the product photo and 118 KB for the collection outfit. **Most of the time goes on render delay.** The gallery is drawn by JavaScript after `main.js` → view module → `catalog.json` + `pages.json`. Under simulated slow 4G every round trip costs about 150 ms.

Already done:
- `modulepreload` for the route's modules;
- `fetch` preloads for both JSON files;
- an AVIF `imagesrcset` preload for the product page's first photo;
- CLS shell fixes.

On WordPress mobile this moved product LCP from 4.35 s to 3.30 s. Collection LCP didn't improve (4.35 s, then 4.65 s), because it has no image preload yet.

Next, not done yet:
1. Make the server-rendered product and collection HTML the first paint, using the same `<picture>` markup, and hydrate it instead of replacing it.
2. Add a 720 w image size so 412 px phones at DPR 1.75 don't download the 960 w file.
3. Inline the per-route catalog slice so the client has no `catalog.json` fetch.

## Links and commerce
`links.json` (`pipeline/check_links.py`):
- 13 external links checked: 0 failures;
- **all 30 variant cart permalinks return 302 to `/cart`**;
- 0 missing local assets.

Instagram and TikTok can't be reached from this sandbox, so they are marked "unverified", not passed.

## Asset weight (`perf.json`)
- Originals: 143.9 MB. Optimised library: 22.2 MB (−84.6 %). These are all widths and formats; a visitor downloads only what their viewport needs.
- First-load critical path:
  - HTML + CSS: 37.5 KB
  - app JS: 88 KB (all modules)
  - 2 preloaded fonts: 41 KB
  - hero poster: 20 KB AVIF
- Deferred until idle and only when 3D is on: three.js (720 KB) and GSAP + ScrollTrigger (118 KB).
