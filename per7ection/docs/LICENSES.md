# Licences — software and assets

Additional spend on licences: **$0**. Nothing here needs a paid licence, subscription or account.

## Software shipped to visitors
| Component | Version | Licence | Where |
|---|---|---|---|
| three.js (`three.module.min.js`, `three.core.min.js`, `RoomEnvironment.js`) | 0.180.0 | MIT | `app/vendor/` |
| GSAP core and ScrollTrigger | 3.15.1 | GSAP "Standard no-charge" licence (https://gsap.com/standard-license). This covers commercial sites, including stores. | `app/vendor/` |
| Archivo Black | Fontsource 5.x | SIL OFL 1.1 | `app/fonts/` |
| Barlow Condensed 600/700 | Fontsource 5.x | SIL OFL 1.1 | `app/fonts/` |
| Space Grotesk (variable) | Fontsource 5.x | SIL OFL 1.1 | `app/fonts/` |
| Inter Tight (variable) | Fontsource 5.x | SIL OFL 1.1 | `app/fonts/` |
| PER7ECTION District theme and P7 Shopify Bridge plugin | 1.0.0 | GPL-2.0-or-later (WordPress convention). Written for this project. | `wp/` |

Fonts are self-hosted, so visitors' browsers make no requests to Google Fonts or any font CDN.

## Build and QA tools (not shipped)
| Tool | Licence |
|---|---|
| Pillow, numpy | MIT-CMU (HPND) and BSD-3 |
| Playwright with Chromium | Apache-2.0 and BSD-3 |
| axe-core | MPL-2.0 |
| Lighthouse | Apache-2.0 |
| WordPress 7.2 and SQLite Database Integration (local staging only) | GPL-2.0+ |

## Content and images
| Asset group | Origin | Rights |
|---|---|---|
| Product photos, on-location campaign photos and size charts (`app/assets/img/`, `app/assets/tex/`) | Downloaded from the brand's own live store (`backup/<date>/originals`), then resized and re-encoded only. No background removal, retouching or generative fill. | Owned by PER7ECTION. **Not committed** to the public GitHub repo; rebuild them with the pipeline. |
| `brand/mark-white.png` | The exact logo file served by the live Shopify theme. Unchanged. | PER7ECTION trademark |
| `brand/emblem*.png` | The printed 7L emblem, masked out of the brand's own hoodie packshot. Not redrawn. | PER7ECTION trademark |
| Page copy (`assets/pages.json`) and product copy (`catalog.json`) | Copied word for word from the live store | PER7ECTION |
| Material textures (`assets/materials/`) | Generated procedurally with numpy (`process_assets.py`) | CC0, made for this project |
| Environment renders (`assets/renders/`) | Real-time renders of the procedural Three.js scenes (`render_scenes.mjs`). They contain product photos on display panels. | Scene: CC0. Product photos inside: PER7ECTION. |
| AI-generated imagery | **None.** See `03-mcp-and-cost.md` for why. | — |

For each file, `docs/assets_manifest.json` lists its source URL, SHA-256, licence and cost (`total_generation_cost_usd: 0`).
