# Executive Nexus — project tracker

Confirmed expenses: none for Nexus (WordPress.com Personal $9/mo was bought earlier by the founder).
Higgsfield / vidIQ credits: none spent. Any generation is quoted and approved first.

| Phase | Status | Output |
|---|---|---|
| 1 Audit, backup, reference analysis | done | `docs/nexus/reference-board.jpg`, `asset_manifest.json`, `ROLLBACK.md`, web loops in `higgsfield/nexus-refs/web/nexus-*` |
| 2 Fonts + dark tokens + typography | done | `src/nexus.css`, `scripts/nexus-hooks.py`, OFL fonts in `assets/fonts/licenses` |
| 3 Cinematic intro + Z/J hero + render tiers | done | `nexus.js`, hero chambers, footer Visual quality control |
| 3b VFX engine (TS + GLSL) | partial: 4 of 12 components | `src/nexus-fx` — EnergyField (crimson/blue), QuantumBubbles, EnergyNetwork, CinematicLighting; ULTRA only |
| 4 Season 1 theater, showroom, Nexus network, CEO Mode, assistant | todo | |
| 5 Blender procedural assets (GLB) | blocked: Blender/bpy not installed in this environment (bpy wheel needs Python 3.11; env has 3.13) | Three.js procedural geometry used meanwhile |
| 6 QA, perf report, staging review, deploy after approval | todo | |

## Generated assets
- 3 reference clips (founder's Higgsfield jobs 0960b02a, ab9a7fc2, c5cb02a7) → 960px muted web loops (mp4 + webm) and posters.
- 30 keyframes in `higgsfield/nexus-refs/keyframes/`.

## Not available here
- GitHub MCP, WP-CLI (no SSH from this sandbox), Blender. Alternatives: gh CLI, admin buttons in the core plugin, Three.js.

## Staging checkpoint — 2026-12-18
Private artifact "BATHTUB CEOs — Drop 001 preview" updated to version 1797565448-2d1d. bathtubceos.com is unchanged.

## Not built yet
- Season 1 theater + holographic locked-episode door (§11), showroom (§12), cyan assistant (§14)
- VFX: ParticleMaterialization, HologramMaterial, NexusPortal, DigitalDissolve, ReflectiveArchitecture,
  SpatialInterface, TitaniumLogo (the existing 3D emblem in logo3d.js stands in)
- Higgsfield prompts A–H: no paid generation until each is quoted and approved

## Production deploy — 2026-12-18
Founder approved ("Publish site update live"). Theme bathtub-ceos 0.4.0 installed over 0.3.1 on bathtubceos.com, edge cache purged. Plugin unchanged (0.3.3). Verified: / and /shop/ return 200, 0 images without alt. Rollback: docs/nexus/ROLLBACK.md (rebuild 0.3.1 from the pre-nexus commit).

## SEO pass — 2026-12-18 (theme 0.4.2, live)
- One meta description per page (home, shop, tools, collections, products from their short description, other pages from excerpt/content); Jetpack's duplicate description suppressed.
- Shorter titles: home "BATHTUB CEOs – Streetwear for AI Entrepreneurs", shop "Shop Drop 001 – BATHTUB CEOs".
- Branded 1200×630 share image (`assets/img/share/og-default.jpg`, live hero design) fed to Jetpack Open Graph; X card is summary_large_image.
- Canonical link on the shop and collection archives; BreadcrumbList JSON-LD on shop, collections, published products and pages.
- /about/ (still WordPress's sample page) 302-redirects to /#about until a real About page is written.
- Verified with rendered-page-get on /, /shop/, /tools/, /about/. Core Web Vitals (real visitors, 28 days): LCP 1.32 s, INP 64 ms, CLS 0.004 — all good.
- About page written and published (page 1, 2026-12-18), so the /about/ redirect no longer fires. Copy uses only existing site claims; contact details still to come.
- Theme 0.4.3: header and menu About links now open /about/ (aria-current set there); the temporary sample-page redirect is removed.
- Open for the founder: a contact email and a short founder line for the About page; Google Search Console / Bing verification codes; Jetpack sitemap lists only / and /about/ until it regenerates.
