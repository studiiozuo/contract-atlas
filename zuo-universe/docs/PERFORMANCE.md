# Performance audit (measured)

Produced by `npm run perf` (frontend/e2e/perf.audit.ts → tests/results/perf.json → `python -m zuo_services report`).
The numbers are **measured**, not estimated, under these conditions:

- The server was PHP's built-in server with SQLite, **uncompressed** (no gzip), so the transfer column is
  raw bytes. A production host with gzip/brotli sends roughly 30% of the JS size.
- WebGL was **SwiftShader software rendering** (no GPU in the build container), so FPS is a worst-case
  CPU-rendering figure. On real GPUs the same scenes run at display refresh. The tier system and
  PerformanceMonitor lower DPR and particle counts automatically when FPS drops.
- "iphone" is Chromium emulating an iPhone 15 viewport, DPR and UA, not Safari on real hardware.

Optimisations in place: server-rendered LCP text (no JS on the critical path); preloaded woff2 fonts;
lazy islands (400 px margin); code-split chunks (react / r3f / d3 / motion); render loop paused off-screen
and in hidden tabs; canvas unmounted after 15 s off-screen; adaptive DPR; tiered particles and geometry
detail; no HDR, Draco or CDN downloads; static fallback.


- measured: 2026-12-16T09:28:39.579Z
- browser: Chromium 158.0.8127.88
- server: PHP built-in server + SQLite (local, uncached)
- gpu: SwiftShader software WebGL (no GPU in CI) - real devices render faster

| Page | Device | Renderer | FCP ms | LCP ms | CLS | FPS (median) | Long tasks | JS KiB | Transfer KiB |
|---|---|---|---|---|---|---|---|---|---|
| / | desktop | ANGLE  ), SwiftShader driver) | 160 | 160 | 0.002 | 15 | 53 | 1,402 | 1,552 |
| /animation-studio/ | desktop | ANGLE  ), SwiftShader driver) | 192 | 192 | 0.004 | 30 | 6 | 1,397 | 1,547 |
| /engineering-lab/ | desktop | ANGLE  ), SwiftShader driver) | 192 | 192 | 0.006 | 60 | 12 | 1,397 | 1,547 |
| /ip-gallery/ | desktop | ANGLE  ), SwiftShader driver) | 168 | 168 | 0.008 | 10 | 116 | 1,397 | 1,655 |
| /venture-district/ | desktop | ANGLE  ), SwiftShader driver) | 196 | 196 | 0.010 | 10 | 175 | 1,397 | 1,547 |
| /command-center/ | desktop | ANGLE  ), SwiftShader driver) | 208 | 208 | 0.012 | 20 | 126 | 1,404 | 1,555 |
| / | iphone | ANGLE  ), SwiftShader driver) | 156 | 156 | 0.000 | 60 | 2 | 1,402 | 1,552 |
| /animation-studio/ | iphone | ANGLE  ), SwiftShader driver) | 120 | 120 | 0.000 | 60 | 4 | 1,397 | 1,547 |
| /engineering-lab/ | iphone | ANGLE  ), SwiftShader driver) | 164 | 164 | 0.000 | 30 | 24 | 1,397 | 1,547 |
| /ip-gallery/ | iphone | ANGLE  ), SwiftShader driver) | 140 | 140 | 0.000 | 30 | 16 | 1,397 | 1,655 |
| /venture-district/ | iphone | ANGLE  ), SwiftShader driver) | 144 | 144 | 0.000 | 12 | 185 | 1,397 | 1,547 |
| /command-center/ | iphone | ANGLE  ), SwiftShader driver) | 172 | 172 | 0.000 | 30 | 12 | 1,404 | 1,555 |

Budget: LCP ≤ 2500 ms, CLS ≤ 0.1. 0 of 12 measurements over budget.
