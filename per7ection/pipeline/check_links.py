#!/usr/bin/env python3
"""Agent 06 helper: broken-link + commerce-link checker.

Checks every external URL the site links to (Shopify product pages, policies, order tracking,
account, social), every local asset referenced by catalog.json, and that each variant ID in the
catalog is accepted by Shopify's cart permalink (302 -> /cart). Uses curl so the environment's
HTTPS proxy is honoured. Read-only: a cart permalink only creates an empty cart session.

Writes docs/test-results/links.json and prints a summary.
"""
import json, pathlib, re, subprocess, datetime as dt

ROOT = pathlib.Path(__file__).resolve().parents[1]
APP = ROOT / "app"
SHOP = "https://www.per7ection.us"


def head(url: str) -> tuple[str, str]:
    out = subprocess.run(["curl", "-sS", "-o", "/dev/null", "-D", "-", "-A", "Mozilla/5.0 P7-LinkCheck", "--max-time", "20", url],
                         capture_output=True, text=True)
    codes = re.findall(r"^HTTP/[\d.]+ (\d+)", out.stdout, re.M)
    loc = re.findall(r"^location: (.*)$", out.stdout, re.M | re.I)
    return (codes[-1] if codes else "ERR"), (loc[-1].strip() if loc else "")


def main() -> None:
    cat = json.loads((APP / "assets/catalog.json").read_text())
    src = "\n".join(p.read_text() for p in list((APP / "js").rglob("*.js")) + [APP / "index.html", ROOT / "wp/per7ection-district/index.php"])
    external = sorted(set(u.rstrip("'\"`),") for u in re.findall(r"https://[\w.-]+\.(?:us|com)/[^\s'\"`<>)]*", src)
                          if "${" not in u))
    external += [p["url"] for p in cat["products"]]
    results = {"checked_utc": dt.datetime.now(dt.timezone.utc).isoformat(), "external": [], "assets_missing": [], "variants": []}
    for u in sorted(set(external)):
        code, loc = head(u)
        entry = {"url": u, "status": code, "location": loc, "ok": code in ("200", "301", "302")}
        if code == "403" and re.search(r"instagram\.com|tiktok\.com", u):
            entry.update(ok=None, note="not verifiable from this sandbox: host blocked by its network policy (link copied verbatim from the live site)")
        results["external"].append(entry)
    for p in cat["products"]:
        for im in p["images"]:
            for path in list(im["webp"].values()) + list(im["avif"].values()) + [im["texture"]]:
                if not (APP / path).exists():
                    results["assets_missing"].append(path)
        for v in p["variants"]:
            code, loc = head(f"{SHOP}/cart/{v['id']}:1?storefront=true")
            results["variants"].append({"product": p["handle"], "size": v["title"], "variant_id": v["id"], "status": code,
                                        "lands_on_cart": "/cart" in loc, "ok": code == "302" and "/cart" in loc})
    bad = [e for e in results["external"] if e["ok"] is False] + [v for v in results["variants"] if not v["ok"]]
    results["summary"] = {"external_links": len(results["external"]), "variant_permalinks": len(results["variants"]),
                          "assets_missing": len(results["assets_missing"]), "failures": len(bad)}
    out = ROOT / "docs/test-results"; out.mkdir(parents=True, exist_ok=True)
    (out / "links.json").write_text(json.dumps(results, indent=1))
    print(json.dumps(results["summary"]))
    for b in bad:
        print("  FAIL", b)


if __name__ == "__main__":
    main()
