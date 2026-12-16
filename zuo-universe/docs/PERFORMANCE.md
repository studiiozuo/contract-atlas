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
detail; no HDR, Draco or CDN downloads; static fallback. Post-processing is split into lazy chunks per
tier (low: none; medium: `fx`, ~78 KB gzipped; high: `fx` + `fx-ao`, ~184 KB gzipped) and is switched
off at runtime if the device can't hold frame rate.

**About the FPS column.** Since the 1.1 visual upgrade (refraction, bloom, ambient occlusion, HDR
pipeline), software rendering is much slower than before (for example 15 → 3 FPS on the desktop home
page), because SwiftShader runs every pass on the CPU. These figures are not representative of GPUs;
they are kept as a relative worst case. LCP and CLS are unaffected because the page text is
server-rendered and the 3D loads after it.


- measured: 2026-12-16T11:08:26.079Z
- browser: Chromium 158.0.8127.88
- server: PHP built-in server + SQLite (local, uncached)
- gpu: SwiftShader software WebGL (no GPU in CI) - real devices render faster

| Page | Device | Renderer | FCP ms | LCP ms | CLS | FPS (median) | Long tasks | JS KiB | Transfer KiB |
|---|---|---|---|---|---|---|---|---|---|
| / | desktop | ANGLE  ), SwiftShader driver) | 160 | 160 | 0.002 | 3 | 15 | 1,631 | 1,784 |
| /animation-studio/ | desktop | ANGLE  ), SwiftShader driver) | 392 | 392 | 0.004 | 7 | 58 | 1,626 | 1,779 |
| /engineering-lab/ | desktop | ANGLE  ), SwiftShader driver) | 212 | 212 | 0.006 | 7 | 87 | 1,626 | 1,779 |
| /ip-gallery/ | desktop | ANGLE  ), SwiftShader driver) | 212 | 212 | 0.008 | 3 | 64 | 1,626 | 1,887 |
| /venture-district/ | desktop | ANGLE  ), SwiftShader driver) | 492 | 492 | 0.010 | 4 | 60 | 1,626 | 1,779 |
| /command-center/ | desktop | ANGLE  ), SwiftShader driver) | 584 | 584 | 0.012 | 4 | 102 | 1,634 | 1,787 |
| / | iphone | ANGLE  ), SwiftShader driver) | 144 | 144 | 0.000 | 10 | 45 | 1,631 | 1,784 |
| /animation-studio/ | iphone | ANGLE  ), SwiftShader driver) | 132 | 132 | 0.000 | 15 | 88 | 1,626 | 1,779 |
| /engineering-lab/ | iphone | ANGLE  ), SwiftShader driver) | 116 | 116 | 0.000 | 15 | 138 | 1,626 | 1,779 |
| /ip-gallery/ | iphone | ANGLE  ), SwiftShader driver) | 172 | 172 | 0.000 | 8 | 112 | 1,626 | 1,887 |
| /venture-district/ | iphone | ANGLE  ), SwiftShader driver) | 180 | 180 | 0.000 | 3 | 70 | 1,626 | 1,779 |
| /command-center/ | iphone | ANGLE  ), SwiftShader driver) | 412 | 412 | 0.000 | 6 | 126 | 1,634 | 1,787 |

Budget: LCP ≤ 2500 ms, CLS ≤ 0.1. 0 of 12 measurements over budget.
