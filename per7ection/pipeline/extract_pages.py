#!/usr/bin/env python3
"""Pull verbatim brand copy (about, contact, shipping, refund) from the backup into app/assets/pages.json.
Copy is never rewritten; each entry keeps its canonical Shopify URL so legal text stays authoritative there."""
import html, json, pathlib, re
ROOT = pathlib.Path(__file__).resolve().parents[1]
B = ROOT / "backup" / (ROOT / "backup/LATEST").read_text().strip() / "pages"
PAGES = {"about": ("pages__about-us.html", "/pages/about-us"), "contact": ("pages__contact.html", "/pages/contact"),
         "shipping": ("policies__shipping-policy.html", "/policies/shipping-policy"),
         "returns": ("policies__refund-policy.html", "/policies/refund-policy")}
def paras(f):
    h = (B / f).read_text()
    m = re.search(r'<main.*?</main>', h, re.S); h = m.group(0) if m else h
    h = re.sub(r'<(script|style|svg)[^>]*>.*?</\1>', '', h, flags=re.S)
    h = re.sub(r'</?(p|h[1-6]|li|br|div)[^>]*>', '\n', h)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    lines = [re.sub(r'\s+', ' ', l).strip() for l in t.split('\n')]
    return [l for l in lines if l]
out = {}
for k, (f, url) in PAGES.items():
    ps = paras(f)
    out[k] = {"title": ps[0], "paragraphs": ps[1:], "canonical": "https://www.per7ection.us" + url}
(ROOT / "app/assets/pages.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
for k, v in out.items(): print(k, v["title"], len(v["paragraphs"]), "paras |", v["paragraphs"][0][:70])
