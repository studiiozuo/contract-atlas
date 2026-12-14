"""SEC EDGAR: new venture funds (investor leads) and similar companies raising money.

Reads, public and free:
  * EDGAR's "latest filings" Atom feed for Form D and Form C (it covers about the last
    few business days, so every scan pages through it and the radar keeps a rolling store)
      https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=D&start=0&count=100&output=atom
  * each original filing's primary XML document
      https://www.sec.gov/Archives/edgar/data/<cik>/<accession-no-dashes>/primary_doc.xml

Classified as:
  * "fund":    Form D where industryGroupType is "Pooled Investment Fund" and
               investmentFundType is "Venture Capital Fund": a VC fund that just raised.
  * "similar": Form D or Form C companies whose name, website or industry matches
               the brand's lane (see SIMILAR_CORE / SIMILAR_NEAR).
Field names were checked against real filings (Form D: entityName, industryGroupType,
investmentFundType, totalOfferingAmount, totalAmountSold; Form C: nameOfIssuer,
issuerWebsite, offeringAmount, maximumOfferingAmount, deadlineDate, companyName = portal).

SEC fair access: declared User-Agent with contact (RADAR_CONTACT), well under 10 requests/s.
Only company-level facts are kept; people named in filings are never stored.
"""
from __future__ import annotations

import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

from .net import Fetcher, SourceError

FEED = "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type={form}&company=&dateb=&owner=include&start={start}&count=100&output=atom"
DOC = "https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/primary_doc.xml"
ATOM = "{http://www.w3.org/2005/Atom}"
TITLE = re.compile(r"^(?P<form>[\w/ -]+?) - (?P<name>.+?) \((?P<cik>\d{10})\)")
ACC = re.compile(r"(\d{10}-\d{2}-\d{6})")

# What "similar" means for BATHTUB CEOs: apparel / merch brands, and brands for founders & creators.
SIMILAR_CORE = ["apparel", "clothing", "streetwear", "fashion", "merch", "merchandise", "garment", "wear", "tees", "t-shirt", "hoodie", "threads", "outfitters", "loungewear"]
SIMILAR_NEAR = ["brand", "brands", "lifestyle", "goods", "collective", "club", "creator", "creators", "founder", "founders", "entrepreneur", "culture", "studio", "drip", "supply"]


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _first(root: ET.Element, *names: str) -> str | None:
    for el in root.iter():
        if _local(el.tag) in names and (el.text or "").strip():
            return el.text.strip()
    return None


def _num(v: str | None) -> float | None:
    try:
        return float(v) if v not in (None, "", "Indefinite", "None") else None
    except ValueError:
        return None


def parse_feed(xml: bytes) -> list[dict]:
    out = []
    for e in ET.fromstring(xml).iter(ATOM + "entry"):
        m = TITLE.match((e.findtext(ATOM + "title") or "").strip())
        link = e.find(ATOM + "link")
        href = link.get("href") if link is not None else ""
        acc = ACC.search(href or "") or ACC.search(e.findtext(ATOM + "id") or "")
        if m and acc:
            out.append({"form": m["form"].strip(), "name": m["name"].strip(), "cik": m["cik"], "accession": acc[1],
                        "filed": (e.findtext(ATOM + "updated") or "")[:10], "index_url": href})
    return out


def website(v: str | None) -> str | None:
    """Filings carry websites as typed ("www.Brand.com", "brand.com/x"): normalise to https://host/path."""
    if not v:
        return None
    v = v.strip()
    m = re.match(r"^(?:https?://)?([^/\s]+)(/\S*)?$", v, re.I)
    if not m or "." not in m[1]:
        return None
    return f"https://{m[1].lower()}{m[2] or ''}"


def parse_doc(xml: bytes) -> dict:
    r = ET.fromstring(xml)
    d = {
        "state": _first(r, "stateOrCountry"),
        "industry": _first(r, "industryGroupType"),
        "fund_type": _first(r, "investmentFundType"),
        "offering_usd": _num(_first(r, "totalOfferingAmount", "maximumOfferingAmount")),
        "minimum_usd": _num(_first(r, "offeringAmount")),           # Form C target
        "sold_usd": _num(_first(r, "totalAmountSold")),
        "website": website(_first(r, "issuerWebsite")),
        "portal": _first(r, "companyName"),                          # Form C: the funding portal
        "deadline": _first(r, "deadlineDate"),
        "revenue_usd": _num(_first(r, "revenueMostRecentFiscalYear")),
        "employees": _num(_first(r, "currentEmployees")),
    }
    return {k: v for k, v in d.items() if v not in (None, "")}


def similarity(name: str, doc: dict) -> dict | None:
    hay = f"{name} {doc.get('website', '')}".lower()
    words = set(re.findall(r"[a-z][a-z-]+", hay.replace(".", " ").replace("/", " ")))
    core = [w for w in SIMILAR_CORE if w in words]
    near = [w for w in SIMILAR_NEAR if w in words]
    retail = doc.get("industry") == "Retailing"
    if not core and not retail and len(near) < 2:
        return None
    score = min(100, 55 * bool(core) + 10 * max(0, len(core) - 1) + 15 * len(near) + 20 * retail)
    return {"score": score, "matched": core + near + (["industry: Retailing"] if retail else []), "estimate": True}


def run(cfg: dict, log) -> list[dict]:
    contact = os.environ.get("RADAR_CONTACT", "").strip()
    if not contact:
        raise SourceError("needs_config", "SEC requires a declared contact in the User-Agent: set RADAR_CONTACT")
    f = Fetcher(agent=contact if "@" in contact else f"BathtubRadar/0.1 {contact}", delay_s=max(0.15, cfg.get("delay_s", 0.25)))
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    out, seen_cik = [], set()
    for form in cfg.get("forms", ["D", "C"]):
        entries = []
        for page in range(cfg.get("pages_per_form", 4)):
            batch = parse_feed(f.get(FEED.format(form=form, start=page * 100), "application/atom+xml", robots=False))
            entries += batch
            if len(batch) < 100:
                break
        mine = [e for e in entries if e["form"] in (form, f"{form}/A")]   # exact match: "D" must not pull in "DEF 14A"
        originals = [e for e in mine if e["form"] == form]
        log(f"  Form {form}: {len(entries)} feed entries, {len(mine)} Form {form} filings ({len(originals)} new offerings), {mine[-1]['filed'] if mine else '—'} → {mine[0]['filed'] if mine else '—'}")
        for en in originals:
            if en["cik"] in seen_cik:
                continue
            seen_cik.add(en["cik"])
            try:
                doc = parse_doc(f.get(DOC.format(cik=int(en["cik"]), acc=en["accession"].replace("-", "")), "application/xml", robots=False))
            except (SourceError, ET.ParseError):
                continue
            base = {"id": f"sec-{en['accession']}", "name": en["name"], "form": form, "filed": en["filed"], "source": "SEC EDGAR",
                    "source_url": en["index_url"], "verified": True, "retrieved_at": now, **doc}
            if form == "D" and doc.get("fund_type") == "Venture Capital Fund":
                spv = bool(re.search(r"\b(spv|series|co-?invest|a series of)\b", en["name"].lower()))
                out.append({**base, "kind": "fund", "spv": spv})
            else:
                sim = similarity(en["name"], doc)
                if sim:
                    out.append({**base, "kind": "similar", "channel": "crowdfunding" if form == "C" else "private raise", "similarity": sim})
    log(f"  {sum(r['kind'] == 'fund' for r in out)} venture funds, {sum(r['kind'] == 'similar' for r in out)} similar companies, {f.requests} requests")
    return out
