"""SEC EDGAR funding signals: recent Form D (private placements) and Form C (Reg CF crowdfunding).

What it reads (public, free, no key):
  * the EDGAR "latest filings" Atom feed per form type
      https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=D&count=100&output=atom
  * each matching filing's primary XML document
      https://www.sec.gov/Archives/edgar/data/<cik>/<accession-no-dashes>/primary_doc.xml

Why it matters for a streetwear founder:
  * Form D shows which consumer / apparel companies just raised, how much was offered
    and sold: competitor funding, and proof that money is moving in the category.
  * Form C shows brands raising from the public through crowdfunding portals: a real,
    founder-accessible route to capital.

SEC's fair-access policy requires a declared User-Agent with a contact and at most
10 requests a second. The contact comes from the RADAR_CONTACT environment variable;
without it this adapter does not run (status "needs_config").

The XML field names follow SEC's published Form D schema; anything not found is
left out rather than guessed. Only company-level facts are kept: the names of
people listed in filings are never stored.
"""
from __future__ import annotations

import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

from .net import Fetcher, SourceError

FEED = "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type={form}&company=&dateb=&owner=include&start=0&count={count}&output=atom"
DOC = "https://www.sec.gov/Archives/edgar/data/{cik}/{acc}/primary_doc.xml"
ATOM = "{http://www.w3.org/2005/Atom}"
TITLE = re.compile(r"^(?P<form>[\w/-]+) - (?P<name>.+?) \((?P<cik>\d{10})\)")
ACC = re.compile(r"(\d{10}-\d{2}-\d{6})")


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _first(root: ET.Element, *names: str) -> str | None:
    for el in root.iter():
        if _local(el.tag) in names and (el.text or "").strip():
            return el.text.strip()
    return None


def _num(v: str | None) -> float | None:
    try:
        return float(v) if v not in (None, "", "Indefinite") else None
    except ValueError:
        return None


def parse_feed(xml: bytes) -> list[dict]:
    out = []
    root = ET.fromstring(xml)
    for e in root.iter(ATOM + "entry"):
        title = (e.findtext(ATOM + "title") or "").strip()
        m = TITLE.match(title)
        link = e.find(ATOM + "link")
        href = link.get("href") if link is not None else ""
        acc = ACC.search(href or "") or ACC.search(e.findtext(ATOM + "id") or "")
        if not m or not acc:
            continue
        out.append({"form": m["form"], "name": m["name"].strip(), "cik": m["cik"], "accession": acc[1],
                    "filed": (e.findtext(ATOM + "updated") or "")[:10], "index_url": href})
    return out


def parse_doc(xml: bytes) -> dict:
    root = ET.fromstring(xml)
    return {k: v for k, v in {
        "state": _first(root, "stateOrCountry"),
        "industry": _first(root, "industryGroupType"),
        "offering_usd": _num(_first(root, "totalOfferingAmount")),
        "sold_usd": _num(_first(root, "totalAmountSold")),
        "intermediary": _first(root, "nameOfIntermediary", "intermediaryName"),  # Form C portals
    }.items() if v not in (None, "")}


def run(cfg: dict, log) -> list[dict]:
    contact = os.environ.get("RADAR_CONTACT", "").strip()
    if not contact:
        raise SourceError("needs_config", "SEC requires a declared contact in the User-Agent: set RADAR_CONTACT, e.g. \"Bathtub CEOs research you@yourdomain\"")
    f = Fetcher(agent=f"BathtubRadar/0.1 {contact}", delay_s=max(0.12, cfg.get("delay_s", 0.25)))
    words = [w.lower() for w in cfg.get("keywords", [])]
    signals = []
    for form in cfg.get("forms", ["D"]):
        entries = parse_feed(f.get(FEED.format(form=form, count=cfg.get("max_filings_per_form", 100)), "application/atom+xml", robots=False))
        log(f"  {form}: {len(entries)} filings in the latest feed")
        for en in entries:
            if not en["form"].startswith(form):
                continue
            try:
                doc = parse_doc(f.get(DOC.format(cik=int(en["cik"]), acc=en["accession"].replace("-", "")), "application/xml", robots=False))
            except (SourceError, ET.ParseError):
                doc = {}
            hay = f"{en['name']} {doc.get('industry', '')}".lower()
            hits = [w for w in words if w in hay]
            if not hits and doc.get("industry") != "Retailing":
                continue
            signals.append({
                "id": f"sec-{en['accession']}",
                "kind": "crowdfunding" if form == "C" else "private-raise",
                "company": en["name"], "form": en["form"], "filed": en["filed"], **doc,
                "matched": hits or ["industry: Retailing"],
                "source": "SEC EDGAR", "source_url": en["index_url"],
                "verified": True,
                "retrieved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            })
    log(f"  {len(signals)} matching signals, {f.requests} requests")
    return signals
