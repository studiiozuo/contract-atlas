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

## Season 1 episodes 1–3 — 2026-12-20 (live)
- Source: three OpenArt renders from the founder, re-encoded to 720p H.264 with fast start (E1 0:30, E2 1:30, E3 1:30).
- Delivered with a one-time import plugin (`tools/episode-import/`): videos moved into the private episodes folder under random 128-bit names, posters added to the media library (IDs 305, 306, 308), titles and summaries set. The plugin was then deactivated and deleted. Every step is in the audit log.
- Access (founder's choice): E1 free for everyone; E2–E3 locked behind the Season pass or a fan goal. Admins can watch all three. Episodes 4–11 unchanged.
- Titles: E1 "The Boardroom Call", E2 "Poolside Operations", E3 "The Invitation" (editable in wp-admin → BATHTUB CEOs → Episodes).
- Core plugin 0.3.4: admin uploads also get unguessable file names, because nginx on WordPress.com ignores the folder's .htaccess.

## Theme 0.4.4: Golden Hour + Season 1 cast (deployed 2026-12-20)
- Warm Golden Hour palette and imagery taken from the new episode; leftover cobalt accents moved to gold.
- Hero Z/J chamber cards replaced by a three-card Season 1 cast (E01 The CEO, E02 The operator, E03 The founder), cut from the founder's episode files; mobile cast row sits above the tub with captions below each card.
- Player: "Night shift" filler clip removed; the player opens on Episode 1 (free). Live site streams E1 via signed links; the static preview uses a local copy under preview/media (gitignored, not in the theme).
- Episode rail: E3 teaser with a sharp thumbnail, other locked episodes blurred.
- Episode 3 poster on live replaced: media 308 -> 311 (founder close-up), via the import plugin's new poster-only mode; plugin removed afterwards.

## Theme 0.4.5–0.4.6 + core 0.3.5–0.3.6: KAI × BATHTUB CEOs Episode 01 merch (deployed 2026-12-20)
- Two new pre-release drafts from the founder's mockups: BC-D001-19 Episode 01 Tee (white/Porcelain, $35 planned) and BC-D001-20 Episode 01 Hoodie (Obsidian, $65 planned). Live products 315 and 325, both drafts, out of stock. They are the only featured items on the home page ("Episode 01 merch" rail).
- The tee was first added in Bone, then switched to the founder's white mockup: the one-time catalogue sync v1.1.0 refreshed its images (new media 344, old 316/317 kept in media) and removed 7 Bone variations. Plugin removed after the run. Approval log has the entries.
- Mockups are AI-rendered; separate print artwork files are still to come from the founder.

## Theme 0.4.7: faster first load (deployed 2026-12-20)
- Real-visitor data (28 days, before this change): LCP p75 1.9 s, INP 64 ms, CLS 0.03, all "good". Lab tests need the Business plan, so measured locally (390 px, Chromium).
- three.js (675 KB) and the 3D modules are no longer part of page load: a small loader (`fx-boot.js`) imports them right after the load event; on WordPress they are dynamic import-map dependencies (not preloaded). The lite tier and Save-Data keep the SVG logo and skip three.js entirely.
- Episode cards use 480 px thumbnails (`assets/img/eps/`, ~30 KB each) instead of the full-size 150 KB posters; outfit builder images are lazy instead of high priority.
- Local home page (mobile): load event 3.1 s -> 1.0 s, images 1.39 MB -> 0.55 MB, total 3.0 MB -> 2.2 MB (three.js now after load). 3D logo still appears during the intro (1.5 s mobile, 2.0 s desktop).
