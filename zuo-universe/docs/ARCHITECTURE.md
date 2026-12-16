# Architecture

## Principles
1. **Content first.** Every page is complete server-rendered HTML. The headings, text, lists, tables,
   forms and links that a crawler, screen reader or no-JS visitor needs are always in the markup.
2. **Islands.** JavaScript enhances `[data-island]` elements. Each declares its name and JSON props, and is
   mounted lazily when it nears the viewport (IntersectionObserver, 400 px margin). Islands either
   *replace* their server fallback (economics, radar, player) or *append* to it (timeline, inquiry).
3. **3D is optional and budgeted.** Scenes load only where they appear, pause when off-screen or when the
   tab is hidden, unmount after 15 s off-screen, and fall back to static on WebGL loss, low capability or
   user choice.

## Request flow
```
WordPress request
  └─ template (front-page / environment / single)       ← PHP, inc/template-tags.php, template-parts/
       ├─ server HTML for all content
       ├─ <div data-island="nexus" data-props='{…}'>     ← fallback markup inside
       └─ <script type="application/json" id="zuo-data">  ← zuo_universe_payload(): public content only
Browser
  └─ assets/dist/main-*.js (module)  ← frontend/src/main.tsx
       ├─ reads #zuo-data, prefs (localStorage), device tier
       ├─ mounts eager islands (controls, intro, hero/env scene) and lazy islands on approach
       └─ dynamic import() per island → code-split chunks (react, r3f, d3, motion)
```

## Environments
`inc/environments.php` is the single registry: key, slug, title, kicker, summary, index and nav label.
Rewrite rules map `/<slug>/` to `environment.php`, which renders `template-parts/environment-<key>.php`.
Sections can be turned off in Settings, and a disabled environment returns 404 and disappears from nav,
the sitemap and the Nexus.

| Key | URL | Scene |
|---|---|---|
| studio | /animation-studio/ | screen wall of series |
| lab | /engineering-lab/ | agent network graph (workflows.json) |
| agency | /pixelspun-agency/ | floating desktop + phone previews |
| gallery | /ip-gallery/ | GLB merch on a pedestal (OrbitControls + arrow keys) |
| ventures | /venture-district/ | one tower per venture |
| capabilities | /capability-matrix/ | D3 radar + accessible table |
| command | /command-center/ | DAG simulation (no 3D) |
| timeline | /founder-timeline/ | timeline (verified dates only) |
| nextbuild | /next-build/ | four inquiry pathways |
| resume | /resume/ | printable résumé, no scene |

## Content model
Custom post types: project, series, episode, case study, venture, agent, skill, character, merch,
timeline, testimonial, and inquiry (private). Taxonomies: project category, technology, industry,
status, discipline. Fields are declared once in `zuo_fields()`; the meta boxes, sanitisation,
`register_post_meta` (REST) and the client payload all derive from that schema.

## Device tiers
`frontend/src/lib/device.ts` picks **high / medium / low / static** from WebGL2 support, GPU renderer
string, `deviceMemory`, core count, screen size, Save-Data and reduced motion. A visitor override is
stored in `zuo:prefs`. The tier sets DPR range, particle count, geometry detail, material quality
(transmission, iridescence, anisotropy on medium/high) and post-processing (none on low; bloom and
grading on medium; plus ambient occlusion on high). Effects are lazy chunks (`fx`, `fx-ao`), so a tier
never downloads code it doesn't run; `e2e/tiers.spec.ts` checks this. At runtime `PerformanceMonitor`
lowers DPR when FPS drops and, if the device keeps struggling, switches post-processing off.

## Shared numbers
The economics formula exists in PHP (`zuo_economics`), TypeScript (`lib/economics.ts`) and Python
(`zuo_services/economics.py`) with identical clamps, and tests pin the same reference values. The PHP
version renders the no-JS result; the TS version updates live.

## Generated data
`services/zuo_services/workflow.py` builds `data/workflows.json` from the agent records: the network
graph plus a sample production DAG, labelled as sample data. A pytest test fails if the checked-in file is
stale. `procedural.py` writes the GLB models. `package-theme.sh` regenerates both.

## Elementor
Elementor is optional. With it active, a **Zuo Universe** widget exposes the ten modules (nexus,
economics, pipeline, capabilities, timeline, command, agents, ventures, merch, inquiry), and theme
locations are registered. Without Elementor the same modules are available through the shortcode
`[zuo_module name="economics"]`.
