"""SEC EDGAR full-text search: brands similar to BATHTUB CEOs that raised through crowdfunding.

Uses the search service behind sec.gov/edgar/search (EDGAR full-text search):
    https://efts.sec.gov/LATEST/search-index?q="streetwear"&forms=C&dateRange=custom&startdt=…&enddt=…
Each hit is a Form C (Regulation Crowdfunding) document mentioning the phrase. For every
company found, the radar reads that filing's primary_doc.xml for its website, raise target,
funding portal, deadline, revenue and headcount (company-level facts only).

Core phrases are searched as exact phrases and decide who is in the feed; "near" phrases
(all words present) only add to the score of companies that already matched a core phrase.
Similarity (0-100) is an ESTIMATE: which of our lane's phrases the company's filings
mention, weighted toward the core ones.
"""
from __future__ import annotations

import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote

from .net import Fetcher, SourceError
from .sec_edgar import DOC, parse_doc

FTS = "https://efts.sec.gov/LATEST/search-index?q={q}&forms={forms}&dateRange=custom&startdt={start}&enddt={end}"


def _company(display: str) -> str:
    return re.sub(r"\s*\(CIK \d+\)\s*$", "", display).strip()


def run(cfg: dict, log) -> list[dict]:
    contact = os.environ.get("RADAR_CONTACT", "").strip()
    if not contact:
        raise SourceError("needs_config", "SEC requires a declared contact in the User-Agent: set RADAR_CONTACT")
    f = Fetcher(agent=contact, delay_s=max(0.2, cfg.get("delay_s", 0.3)))
    end = date.today()
    start = end - timedelta(days=int(cfg.get("lookback_days", 730)))
    phrases = cfg.get("phrases", {})
    found: dict[str, dict] = {}
    for weight, qs in (("core", phrases.get("core", [])), ("near", phrases.get("near", []))):
        for q in qs:
            url = FTS.format(q=quote(f'"{q}"' if weight == "core" else q), forms=",".join(cfg.get("forms", ["C"])), start=start.isoformat(), end=end.isoformat())
            data = json.loads(f.get(url, "application/json", robots=False))
            hits = data.get("hits", {}).get("hits", [])
            log(f"  “{q}”: {data.get('hits', {}).get('total', {}).get('value', 0)} documents")
            for h in hits:
                s = h.get("_source", {})
                ciks = s.get("ciks") or []
                if not ciks or not s.get("display_names"):
                    continue
                cik = ciks[0]
                rec = found.setdefault(cik, {"cik": cik, "name": _company(s["display_names"][0]), "filings": {}, "core": set(), "near": set(),
                                             "location": (s.get("biz_locations") or [None])[0]})
                rec[weight].add(q)
                rec["filings"][s.get("adsh")] = {"form": s.get("form"), "filed": s.get("file_date")}
    # "near" phrases only rank companies that already match a core phrase: on their own they
    # pull in any filing that happens to mention e.g. founders and apparel somewhere.
    found = {k: v for k, v in found.items() if v["core"]}
    log(f"  {len(found)} companies match a core phrase ({f.requests} searches)")
    out = []
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for cik, r in sorted(found.items(), key=lambda kv: -len(kv[1]["core"]) - len(kv[1]["near"]))[: cfg.get("max_companies", 40)]:
        # newest original Form C (fall back to newest of any) for the offering facts
        fl = sorted(r["filings"].items(), key=lambda kv: kv[1]["filed"] or "", reverse=True)
        adsh, meta = next(((a, m) for a, m in fl if m["form"] == "C"), fl[0])
        try:
            doc = parse_doc(f.get(DOC.format(cik=int(cik), acc=adsh.replace("-", "")), "application/xml", robots=False))
        except (SourceError, ET.ParseError):
            doc = {}
        score = min(100, 45 * bool(r["core"]) + 15 * max(0, len(r["core"]) - 1) + 20 * len(r["near"]))
        out.append({
            "id": f"fts-{cik}", "kind": "similar", "name": r["name"], "form": meta["form"], "filed": meta["filed"],
            "channel": "crowdfunding", "location": r["location"], **{k: v for k, v in doc.items() if k not in ("industry", "fund_type")},
            "similarity": {"score": score, "matched": sorted(r["core"]) + sorted(r["near"]), "estimate": True},
            "filings": len(r["filings"]), "source": "SEC EDGAR full-text search",
            "source_url": f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={cik}&type=C&dateb=&owner=include&count=40",
            "verified": True, "retrieved_at": now,
        })
    log(f"  read {len(out)} Form C filings; {f.requests} requests total")
    return out
