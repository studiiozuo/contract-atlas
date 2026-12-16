# The Zuo Universe

An immersive 3D portfolio for **Yang Zuo — AI Creative Technologist & Founder**, built as a custom
WordPress theme (`zuo-universe`). Content is server-rendered PHP and fully readable without JavaScript.
React + Three.js "islands" add the 3D experience on top: the opening cinematic, the Nexus, and one scene
per environment.

> **One Mind. Infinite Creation.**

## What is in this folder

```
zuo-universe/
├── theme/zuo-universe/      The WordPress theme (this is what ships)
│   ├── inc/                 Content model, admin UI, REST, inquiries, SEO, Elementor bridge
│   ├── template-parts/      Server-rendered modules and the ten environments
│   ├── assets/css|fonts|img|models|dist   Design system, OFL fonts, OG image, GLB models, built JS
│   └── data/                seed.json (initial content), workflows.json (generated)
├── frontend/                React 19 + TypeScript + Vite 8 + Three.js / R3F / Drei source
│   ├── src/three/           Stage, materials, GLSL shaders, shared scene pieces
│   ├── src/scenes/          Intro, Hero, Nexus, environment, agents, district, merch, devices
│   ├── src/islands/         Hydrated UI: intro, controls, economics, radar (D3), player, command center…
│   └── e2e/                 Playwright end-to-end + measured performance audit
├── services/                Python utilities + optional FastAPI service (zuo_services)
│   ├── zuo_services/        procedural GLB, workflow JSON, validation, images, video, manifest, reports, api
│   ├── blender/             bpy script for higher-fidelity models
│   └── tests/               pytest suite
├── scripts/                 dev-wp.sh (local WordPress), package-theme.sh (ZIP)
├── docs/                    Install, deploy, admin, design system, security, licences, performance…
└── dist-zip/                Built theme ZIP (generated, git-ignored)
```

## Quick start (local)

Requirements: PHP ≥ 8.1 with `pdo_sqlite`, Node 22+, Python 3.11+.

```bash
scripts/dev-wp.sh setup          # downloads WordPress + SQLite plugin + wp-cli into .wp/, installs, seeds content
scripts/dev-wp.sh serve          # http://127.0.0.1:8089  (admin: /wp-admin, user "admin", password $WP_ADMIN_PASSWORD or "admin-local-only" — local only)

cd frontend && npm ci && npm run build      # builds into theme/zuo-universe/assets/dist
```

Package an installable theme: `scripts/package-theme.sh` → `dist-zip/zuo-universe-1.0.2.zip`.

## Tests

| Suite | Command | What it covers |
|---|---|---|
| TypeScript | `cd frontend && npm run typecheck` | strict typecheck |
| Unit (Vitest) | `cd frontend && npm test` | economics parity, simulator (deps, concurrency, QA rework) |
| E2E (Playwright) | `cd frontend && npm run e2e` | no-JS content for every URL, 404, JSON-LD, sitemap, REST, headers, intro skip/Escape/auto-finish, reduced motion, 3D toggle + static fallback, sound pref, Nexus keyboard, calculator, simulation, agent filter, inquiry submit → stored privately, honeypot, mobile drawer + overflow |
| Performance | `cd frontend && npm run perf` | measured FCP/LCP/CLS/FPS/long tasks/JS weight, desktop + iPhone 15 emulation → `docs/PERFORMANCE.md` |
| Python | `cd services && .venv/bin/python -m pytest` | GLB validity, workflow DAG + freshness, validation + secret scanning, images (EXIF strip), ffmpeg probe/thumbnails, manifest licences, API auth + rate limit + CORS |
| PHP | `find theme -name '*.php' -exec php -l {} \;` | syntax |

Last run in this repository: 44/44 Playwright (incl. axe WCAG 2.2 AA on 12 pages), 6/6 Vitest, 28/28 pytest, all PHP files lint clean.

## Documentation

- [docs/INSTALL.md](docs/INSTALL.md): install on any WordPress host
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): staging/production, the optional Python service, cache/CDN
- [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md): editing every section from WordPress admin
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how server rendering, islands and 3D fit together
- [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md): tokens, type, components, motion rules
- [docs/SECURITY.md](docs/SECURITY.md): security checklist
- [docs/ASSET-LICENSES.md](docs/ASSET-LICENSES.md): licensing register for every third-party asset and library
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md): measured performance audit
- [docs/FOUNDER-MATERIALS.md](docs/FOUNDER-MATERIALS.md): what Yang still needs to supply
- [docs/TOOLING-AND-LIMITATIONS.md](docs/TOOLING-AND-LIMITATIONS.md): tools and integrations used, and what was not available
