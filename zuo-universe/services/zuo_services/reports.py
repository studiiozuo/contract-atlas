"""Turn measured Playwright performance JSON into a Markdown report.

Input is written by tests/e2e/perf.spec.ts (one object per page x device):
{ "page", "device", "renderer", "lcp", "fcp", "cls", "fps", "longTasks", "jsBytes", "transferBytes" }

    python -m zuo_services.reports ../tests/results/perf.json --out ../docs/PERFORMANCE.md
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

BUDGET = {"lcp": 2500, "cls": 0.1, "fps": 50}


def _fmt(v, unit=""):
    if v is None:
        return "n/a"
    return f"{v:,.0f}{unit}" if isinstance(v, (int, float)) and abs(v) >= 10 else f"{v}{unit}"


def render(rows: list[dict], meta: dict | None = None) -> str:
    meta = meta or {}
    out = ["# Performance audit (measured)", ""]
    if meta:
        out += [f"- {k}: {v}" for k, v in meta.items()] + [""]
    out += ["| Page | Device | Renderer | FCP ms | LCP ms | CLS | FPS (median) | Long tasks | JS KiB | Transfer KiB |",
            "|---|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        out.append("| {page} | {device} | {renderer} | {fcp} | {lcp} | {cls} | {fps} | {lt} | {js} | {tx} |".format(
            page=r.get("page"), device=r.get("device"), renderer=r.get("renderer", "?"),
            fcp=_fmt(r.get("fcp")), lcp=_fmt(r.get("lcp")),
            cls="n/a" if r.get("cls") is None else f"{r['cls']:.3f}",
            fps=_fmt(r.get("fps")), lt=_fmt(r.get("longTasks")),
            js=_fmt((r.get("jsBytes") or 0) / 1024), tx=_fmt((r.get("transferBytes") or 0) / 1024)))
    fails = [r for r in rows if (r.get("lcp") or 0) > BUDGET["lcp"] or (r.get("cls") or 0) > BUDGET["cls"]]
    out += ["", f"Budget: LCP ≤ {BUDGET['lcp']} ms, CLS ≤ {BUDGET['cls']}. "
            f"{len(fails)} of {len(rows)} measurements over budget."]
    return "\n".join(out) + "\n"


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("src", type=Path)
    ap.add_argument("--out", type=Path)
    a = ap.parse_args(argv)
    data = json.loads(a.src.read_text(encoding="utf-8"))
    md = render(data.get("results", data) if isinstance(data, dict) else data, data.get("meta") if isinstance(data, dict) else None)
    if a.out:
        a.out.write_text(md, encoding="utf-8")
    print(md)


if __name__ == "__main__":
    main()
