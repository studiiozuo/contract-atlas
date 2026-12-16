#!/usr/bin/env python3
"""Performance + asset-weight report.

Summarises (a) the asset library: originals vs optimized bytes per format, (b) the critical-path
weight of each route's first load, and (c) Lighthouse lab results if docs/test-results/lighthouse-*.json
exist (produced by tests/lighthouse.mjs). Writes docs/test-results/perf.json.
Nothing here claims field (real-user) Core Web Vitals - these are lab measurements.
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
APP = ROOT / "app"
STAMP = (ROOT / "backup/LATEST").read_text().strip()


def size(p: pathlib.Path) -> int:
    return sum(f.stat().st_size for f in p.rglob("*") if f.is_file()) if p.is_dir() else p.stat().st_size


def main() -> None:
    orig = size(ROOT / "backup" / STAMP / "originals")
    by_fmt = {}
    for f in (APP / "assets").rglob("*"):
        if f.is_file():
            by_fmt[f.suffix] = by_fmt.get(f.suffix, 0) + f.stat().st_size
    critical = {
        "html+css": size(APP / "index.html") + size(APP / "css"),
        "app js (all modules)": size(APP / "js"),
        "fonts (2 preloaded)": size(APP / "fonts/archivo-black.woff2") + size(APP / "fonts/space-grotesk.woff2"),
        "hero poster (1600 avif)": size(APP / "assets/renders/storefront-1600.avif"),
        "three.js (deferred, after idle)": size(APP / "vendor/three.module.min.js") + size(APP / "vendor/three.core.min.js"),
        "gsap + ScrollTrigger (deferred)": size(APP / "vendor/gsap.min.js") + size(APP / "vendor/ScrollTrigger.min.js"),
    }
    lh = {}
    for f in sorted((ROOT / "docs/test-results").glob("lighthouse-*.json")):
        d = json.loads(f.read_text())
        lh[f.stem] = d
    report = {"originals_bytes": orig, "optimized_bytes_by_ext": by_fmt, "optimized_total": sum(by_fmt.values()),
              "reduction_pct": round(100 * (1 - sum(by_fmt.values()) / orig), 1), "critical_path_bytes": critical, "lighthouse": lh}
    (ROOT / "docs/test-results/perf.json").write_text(json.dumps(report, indent=1))
    print(json.dumps({k: v for k, v in report.items() if k != "lighthouse"}, indent=1))


if __name__ == "__main__":
    main()
