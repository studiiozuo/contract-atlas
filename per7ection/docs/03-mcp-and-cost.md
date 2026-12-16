# 03 — MCP discovery, generation decisions and cost (Agent 03)

**Total additional spend: $0.00.** No paid API, plugin, credit, subscription or WordPress plan was used or activated.

## Connected MCP servers, inspected 2026-12-16
| Server | What it actually offers here | Decision |
|---|---|---|
| **Magnific** | **Not connected** in this session | Skipped, as the brief allows. Every asset it would have made is replaced below at $0. |
| **WordPress.com** | 9 sites on the account, **none of them PER7ECTION**. Several are other brands' sites. Uploading a custom theme or plugin to WordPress.com needs a plan with hosting features. | Built a standard theme + plugin, tested on a **real local WordPress 7.2** (SQLite). Nothing was deployed to any account site. Deployment target needs your decision (see DEPLOY.md). |
| **Higgsfield** (image/video/3D generation) | Balance **0.25 credits**, `free_gens: []`. Every generation costs credits. | Not used. |
| **vidIQ** | 150 renewable free-plan credits. Image generation is credit-based, and the licence for commercial e-commerce use isn't stated in the tool. | Not used: the commercial licence couldn't be verified, which the brief requires. |
| **Wix / GoDaddy** | Site builders and stores unrelated to this project | Not used. |
| **Playwright** | Browser automation | Used for QA and for rendering environment stills. |
| **Shopify** | **No Shopify MCP or Admin API credential** is available | Used the public storefront JSON (read-only) plus cart permalinks. Nothing on the store was written. |
| Blender | Not installed in this environment | The 3D environment is built procedurally in Three.js at runtime, which also avoids large GLB downloads. No GLB files are shipped, so there was nothing to compress. |

## What replaced paid generation
| Brief asked for (where free) | Delivered | Origin / licence |
|---|---|---|
| 4 flagship storefront environments | 4 renders: `storefront`, `storefront-approach`, `storefront-pink`, `storefront-doors` | Real-time renders of the procedural scene (`pipeline/render_scenes.mjs`), CC0 |
| 6 architectural showroom backgrounds | 1 interior render, plus the live 3D showroom (3 zones) | Same |
| 4 mobile campaign compositions | 3 portrait renders (`mobile-*`) used as the art-directed mobile poster | Same |
| 4 material textures | Concrete, brushed aluminium, black steel, smoked glass | numpy procedural, CC0 |
| 6 campaign backgrounds + 8 editorial lifestyle scenes | **The brand's own 38 on-location photographs** (after deduplication) | PER7ECTION-owned. These show the real garments on real people. |

**Why there are no generated models:** the brief forbids misrepresenting garment construction, logos, fit or colour, and it prefers original photography for purchase decisions. PER7ECTION already has a consistent, professional night-shoot campaign with real models. A generated person wearing a generated "V2 hoodie" would be a fabricated product depiction, so none was made.

If you later want AI campaign backgrounds, Magnific or a local open-weight model (FLUX-schnell is Apache-2.0) could produce **environment-only** plates without garments or people. This machine has no GPU, so that wasn't possible here.

Per-asset origin, SHA-256, licence and cost: `docs/assets_manifest.json`, which sums to `total_generation_cost_usd: 0`.
