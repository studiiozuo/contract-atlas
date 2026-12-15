#!/usr/bin/env python3
"""Build the Agent Floor manifest that CEO Mode shows.

Each "agent" on the floor is a real piece of this codebase: an in-browser
engine behind one of the CEO Tools tabs, or a Python job. This script reads the
repository (source files, git history, the WooCommerce draft export) and writes

    preview/assets/js/agents-manifest.js   ->  window.BC_AGENT_MANIFEST = {...}

with one entry per agent: what it does, where it runs, the files it is made of,
when that code last changed, and an SVG avatar generated here.

It never invents activity. Live activity on the floor comes only from real
events on the page (a slogan spun, a fit changed, a tab opened, a scan file
loaded). This file only describes the agents.

Usage:
    python3 scripts/agents/build_agents.py           # write the manifest
    python3 scripts/agents/build_agents.py --check   # validate only (used in CI)

Standard library only. On GitHub Actions it also records which workflow run
built the manifest (from the GITHUB_* environment variables Actions sets).
"""
from __future__ import annotations

import csv
import hashlib
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "preview/assets/js/agents-manifest.js"
CSV = ROOT / "woocommerce/drop-001-products-draft.csv"

# One entry per agent. `sources` are the files the agent is made of.
# `tab` is the CEO Tools panel it powers (None = works across the site).
AGENTS = [
    {
        "id": "dispatch", "name": "Dispatch", "color": "#3154FF", "tab": None,
        "role": "Routes you between the CEO Tools tabs and deep links.",
        "runs": "browser", "eyes": "arrows", "badge": "route",
        "sources": ["preview/assets/js/console.js"],
        "events": ["Opens a tab", "Follows a #link to a tool"],
    },
    {
        "id": "stylist", "name": "Stylist", "color": "#FF5722", "tab": "outfit",
        "role": "Builds and prices fits in the Outfit builder.",
        "runs": "browser", "eyes": "dots", "badge": "hanger",
        "sources": ["preview/assets/js/pages.js", "preview/assets/js/mockups.js"],
        "events": ["Swaps a piece or colour", "Shuffles a fit", "Matches an office", "Adds a fit to the bag"],
    },
    {
        "id": "copywriter", "name": "Copywriter", "color": "#12A150", "tab": "briefing",
        "role": "Writes slogans in the Slogan machine and CEO Studio.",
        "runs": "browser", "eyes": "happy", "badge": "quote",
        "sources": ["preview/assets/js/studio.js"],
        "events": ["Spins a slogan", "Runs the Studio machine", "Remixes a design line"],
    },
    {
        "id": "scout", "name": "Scout", "color": "#0FA3B1", "tab": "radar", "founder": True,
        "role": "Scans public SEC filings for investors and similar brands (Radar).",
        "runs": "python", "eyes": "scan", "badge": "dish",
        "sources": ["scripts/radar/radar.py", "scripts/radar/analyze.py"],
        "events": ["Loads the latest scan file", "Opens on the Radar tab"],
    },
    {
        "id": "clerk", "name": "Catalog Clerk", "color": "#E8A100", "tab": None,
        "role": "Keeps every product a draft until you approve it.",
        "runs": "python", "eyes": "visor", "badge": "tag",
        "sources": ["scripts/package-wp.py", "scripts/export-woocommerce-csv.mjs"],
        "events": ["Rebuilds the WooCommerce draft export when the site is built"],
    },
]

RUNS = {
    "browser": "Your browser · rule-based, no AI service",
    "python": "Python · runs when the site is built, not in your browser",
}


def git(*args: str) -> str:
    try:
        return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return ""


def last_change(paths: list[str]) -> dict | None:
    out = git("log", "-1", "--format=%h%x1f%cI", "--", *paths)
    if not out:
        return None
    sha, when = out.split("\x1f")
    commits = git("rev-list", "--count", "HEAD", "--", *paths)
    return {"sha": sha, "at": when, "commits": int(commits or 0)}


def source_info(path: str) -> dict:
    p = ROOT / path
    text = p.read_text(encoding="utf-8")
    return {"path": path, "lines": text.count("\n") + 1, "kb": round(p.stat().st_size / 1024, 1)}


def catalog_status() -> dict | None:
    if not CSV.exists():
        return None
    with CSV.open(newline="", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r.get("Type") == "variable"]
    return {
        "products": len(rows),
        "drafts": sum(1 for r in rows if r.get("Published") == "0"),
        "supplier_unconfirmed": sum(1 for r in rows if r.get("Meta: _bc_supplier_status") == "unconfirmed"),
        "variations": sum(1 for _ in open(CSV, encoding="utf-8")) - 1 - len(rows),
    }


# ---------------------------------------------------------------- avatars ----
def shade(hex_color: str, amount: float) -> str:
    """Lighten (amount > 0) or darken (amount < 0) a #RRGGBB colour."""
    r, g, b = (int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    t = 255 if amount > 0 else 0
    a = abs(amount)
    return "#%02X%02X%02X" % tuple(round(c + (t - c) * a) for c in (r, g, b))


EYES = {
    "dots": '<circle cx="25" cy="33" r="3.6" fill="#fff"/><circle cx="39" cy="33" r="3.6" fill="#fff"/>',
    "happy": '<path d="M21 35q4-6 8 0M35 35q4-6 8 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>',
    "arrows": '<path d="M21 30l4 3-4 3M37 30l4 3-4 3" stroke="#fff" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    "scan": '<rect x="19" y="31" width="26" height="4" rx="2" fill="#fff" opacity=".35"/><rect class="av-scan" x="19" y="31" width="9" height="4" rx="2" fill="#fff"/>',
    "visor": '<rect x="20" y="30" width="9" height="6" rx="3" fill="#fff"/><rect x="35" y="30" width="9" height="6" rx="3" fill="#fff"/>',
}
BADGES = {
    "route": '<path d="M47 51h8m-3-3 3 3-3 3" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    "hanger": '<path d="M51 46.5a2 2 0 1 1 2 2v1.5l5 3.5h-14l5-3.5" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    "quote": '<path d="M47.5 53v-3a3 3 0 0 1 3-3M53.5 53v-3a3 3 0 0 1 3-3" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
    "dish": '<path d="M46.5 53a5 5 0 0 1 8-6.5M49.5 53a2 2 0 0 1 3-2.6" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="56" cy="46" r="1.6" fill="#fff"/>',
    "tag": '<path d="M46 46h6l5 5-5 5-6-6z" stroke="#fff" stroke-width="1.8" fill="none" stroke-linejoin="round"/><circle cx="49" cy="49" r="1.2" fill="#fff"/>',
}


def avatar(agent: dict) -> str:
    """A small robot face, coloured per agent. Deterministic for a given id."""
    c = agent["color"]
    uid = "av" + hashlib.sha1(agent["id"].encode()).hexdigest()[:6]
    light, dark = shade(c, 0.35), shade(c, -0.35)
    return (
        f'<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="av">'
        f'<defs><linearGradient id="{uid}" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{light}"/><stop offset="1" stop-color="{c}"/></linearGradient></defs>'
        f'<line x1="32" y1="6" x2="32" y2="14" stroke="{dark}" stroke-width="2.4" stroke-linecap="round"/>'
        f'<circle class="av-bubble" cx="32" cy="6" r="4" fill="#fff" stroke="{dark}" stroke-width="1.6"/>'
        f'<rect x="10" y="14" width="44" height="38" rx="15" fill="url(#{uid})"/>'
        f'<rect x="10" y="14" width="44" height="38" rx="15" fill="none" stroke="{dark}" stroke-opacity=".35" stroke-width="1.5"/>'
        f'<rect x="7" y="28" width="4" height="10" rx="2" fill="{dark}"/><rect x="53" y="28" width="4" height="10" rx="2" fill="{dark}"/>'
        f'<rect x="16" y="24" width="32" height="18" rx="9" fill="{dark}"/>'
        f'<g class="av-eyes">{EYES[agent["eyes"]]}</g>'
        f'<circle cx="51" cy="51" r="9" fill="{dark}" stroke="#fff" stroke-width="2"/>'
        f'{BADGES[agent["badge"]]}'
        f"</svg>"
    )


# --------------------------------------------------------------- manifest ----
def build() -> dict:
    agents = []
    for a in AGENTS:
        entry = {k: a[k] for k in ("id", "name", "color", "tab", "role", "events")}
        entry["founder"] = bool(a.get("founder"))
        entry["runs"] = RUNS[a["runs"]]
        entry["runtime"] = a["runs"]
        entry["sources"] = [source_info(s) for s in a["sources"]]
        entry["lines"] = sum(s["lines"] for s in entry["sources"])
        entry["code"] = last_change(a["sources"])
        entry["avatar"] = avatar(a)
        agents.append(entry)

    clerk = next(a for a in agents if a["id"] == "clerk")
    clerk["status"] = catalog_status()

    gh = os.environ.get("GITHUB_ACTIONS") == "true"
    built = {
        "at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "by": "GitHub Actions" if gh else "local build",
        "commit": git("rev-parse", "--short", "HEAD") or None,
        "branch": os.environ.get("GITHUB_REF_NAME") or git("rev-parse", "--abbrev-ref", "HEAD") or None,
        "run": int(os.environ["GITHUB_RUN_NUMBER"]) if gh and os.environ.get("GITHUB_RUN_NUMBER", "").isdigit() else None,
    }
    return {"schema": 1, "built": built, "agents": agents}


def validate(manifest: dict) -> list[str]:
    """Checks used in CI: every agent is complete, and every agent id the
    front end emits events for is one this manifest describes."""
    errors = []
    ids = {a["id"] for a in manifest["agents"]}
    for a in manifest["agents"]:
        for key in ("id", "name", "color", "role", "runs", "sources", "avatar"):
            if not a.get(key):
                errors.append(f"{a.get('id', '?')}: missing {key}")
        if not re.fullmatch(r"#[0-9A-Fa-f]{6}", a["color"]):
            errors.append(f"{a['id']}: colour must be #RRGGBB")
    emitted = set()
    for js in (ROOT / "preview/assets/js").glob("*.js"):
        emitted |= set(re.findall(r"""(?:agentSay|BC_AGENT_SAY)\(\s*["']([a-z]+)["']""", js.read_text(encoding="utf-8")))
    for e in sorted(emitted - ids):
        errors.append(f"front end emits events for unknown agent '{e}'")
    for a in sorted(ids - emitted):
        errors.append(f"agent '{a}' never receives events from the front end")
    return errors


def main() -> int:
    manifest = build()
    errors = validate(manifest)
    for e in errors:
        print("error:", e, file=sys.stderr)
    if errors:
        return 1
    if "--check" in sys.argv:
        print(f"agents ok: {len(manifest['agents'])} agents")
        return 0
    body = json.dumps(manifest, indent=1, ensure_ascii=False).replace("</", "<\\/")
    OUT.write_text(
        "/* Generated by scripts/agents/build_agents.py. Do not edit by hand. */\n"
        f"window.BC_AGENT_MANIFEST = {body};\n",
        encoding="utf-8",
    )
    print(f"wrote {OUT.relative_to(ROOT)} ({len(manifest['agents'])} agents)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
