#!/usr/bin/env python3
"""Scout recent open-source micro-interaction effects for the hero's module circles.

Searches GitHub (gh CLI REST search, recently pushed repos) and the npm registry for
button / icon / orb effects: liquid glass, magnetic + spring hover, gooey blobs, ripples,
orbiting particles, conic glow rings. Keeps permissive licences a commercial site may
ship (MIT, Apache-2.0, BSD, ISC, Unlicense, CC0, 0BSD), scores relevance x stars x
freshness and writes docs/ui-effects-scan.md + .json.

Python standard library only; gh uses the session's GitHub login, npm search is public.
Run:  python3 scripts/find-ui-effects.py
"""
import json, math, pathlib, subprocess, urllib.parse, urllib.request
from datetime import datetime, timezone, timedelta

ROOT = pathlib.Path(__file__).resolve().parent.parent
OK = {"mit", "apache-2.0", "bsd-2-clause", "bsd-3-clause", "isc", "unlicense", "cc0-1.0", "0bsd"}
SINCE = (datetime.now(timezone.utc) - timedelta(days=540)).strftime("%Y-%m-%d")
GH_QUERIES = [
    "liquid glass css", "liquid glass svg filter", "magnetic button", "spring animation hover",
    "gooey effect svg", "ripple effect button", "orbit animation css", "conic gradient glow border",
    "micro interactions css", "animated icon button", "glowing border animation", "metaball javascript",
]
NPM_QUERIES = ["liquid glass", "magnetic button", "spring physics animation", "gooey effect", "ripple effect", "glow border"]
TOPIC = ["liquid", "glass", "magnetic", "spring", "gooey", "goo", "ripple", "orbit", "glow", "metaball", "micro-interaction",
         "micro interaction", "hover", "button", "border", "blob", "morph"]
VISUAL = ["css", "svg", "animation", "effect", "webgl", "canvas", "react", "javascript", "ui", "interaction", "shader"]
NOISE = ["template", "boilerplate", "admin", "dashboard", "bot", "api", "sdk", "cli", "theme for", "wordpress", "awesome-"]
now = datetime.now(timezone.utc)


def gh(q):
    r = subprocess.run(["gh", "api", "-X", "GET", "search/repositories", "-f", f"q={q} pushed:>{SINCE}",
                        "-f", "per_page=30", "-f", "sort=stars"], capture_output=True, text=True, timeout=60)
    if r.returncode:
        print("  gh search failed:", q, r.stderr.strip()[:120]); return []
    return json.loads(r.stdout).get("items", [])


def npm(q):
    url = "https://registry.npmjs.org/-/v1/search?" + urllib.parse.urlencode({"text": q, "size": 25})
    try:
        with urllib.request.urlopen(url, timeout=30) as f: return json.load(f).get("objects", [])
    except Exception as e:  # network policy may block the registry; GitHub results still stand
        print("  npm search failed:", q, str(e)[:80]); return []


def relevance(text):
    t = (text or "").lower()
    if any(n in t for n in NOISE): return 0
    a = sum(w in t for w in TOPIC); b = sum(w in t for w in VISUAL)
    return 0 if not a or not b else a + 0.5 * b


def fresh(iso):
    if not iso: return 0.3
    days = (now - datetime.fromisoformat(iso.replace("Z", "+00:00"))).days
    return max(0.15, 1 - days / 540)


def main():
    seen, rows = set(), []
    for q in GH_QUERIES:
        print("github:", q)
        for it in gh(q):
            key = it["full_name"].lower()
            lic = ((it.get("license") or {}).get("spdx_id") or "").lower()
            if key in seen or lic not in OK: continue
            rel = relevance(f"{it['name']} {it.get('description') or ''} {' '.join(it.get('topics') or [])}")
            if not rel: continue
            seen.add(key)
            stars = it.get("stargazers_count", 0)
            rows.append({"source": "github", "name": it["full_name"], "url": it["html_url"], "licence": lic.upper(),
                         "stars": stars, "pushed": (it.get("pushed_at") or "")[:10], "query": q,
                         "about": (it.get("description") or "").strip()[:160],
                         "score": round(rel * math.log10(stars + 10) * fresh(it.get("pushed_at")), 2)})
    for q in NPM_QUERIES:
        print("npm:", q)
        for o in npm(q):
            p = o.get("package", {}); key = "npm:" + p.get("name", "")
            lic = (p.get("license") or "").lower() if isinstance(p.get("license"), str) else ""
            if key in seen or lic not in OK: continue
            rel = relevance(f"{p.get('name')} {p.get('description') or ''} {' '.join(p.get('keywords') or [])}")
            if not rel: continue
            seen.add(key)
            pop = (o.get("score", {}).get("detail", {}) or {}).get("popularity", 0)
            rows.append({"source": "npm", "name": p.get("name"), "url": (p.get("links") or {}).get("npm", ""),
                         "licence": lic.upper(), "stars": None, "pushed": (p.get("date") or "")[:10], "query": q,
                         "about": (p.get("description") or "").strip()[:160],
                         "score": round(rel * (1 + pop * 3) * fresh(p.get("date")), 2)})
    rows.sort(key=lambda r: -r["score"])
    rows = rows[:60]
    (ROOT / "docs").mkdir(exist_ok=True)
    (ROOT / "docs/ui-effects-scan.json").write_text(json.dumps(rows, indent=2))
    md = [f"# Module circle effects scan ({now:%Y-%m-%d})", "",
          f"GitHub repos pushed since {SINCE} plus npm packages, permissive licences only, ranked by relevance x popularity x freshness.",
          "Generated by `scripts/find-ui-effects.py`. Candidates only: nothing here is bundled unless noted in `docs/hero-magnific.md`.", "",
          "| # | Project | Licence | Stars | Last push | About |", "|---|---|---|---|---|---|"]
    for i, r in enumerate(rows, 1):
        md.append(f"| {i} | [{r['name']}]({r['url']}) | {r['licence']} | {r['stars'] if r['stars'] is not None else 'npm'} | {r['pushed']} | {r['about'].replace('|', '/')} |")
    (ROOT / "docs/ui-effects-scan.md").write_text("\n".join(md) + "\n")
    print(f"wrote docs/ui-effects-scan.md ({len(rows)} candidates)")
    for r in rows[:20]: print(f"  {r['score']:6} {r['name']} [{r['licence']}] {r['stars']} {r['pushed']} — {r['about'][:70]}")


if __name__ == "__main__":
    main()
