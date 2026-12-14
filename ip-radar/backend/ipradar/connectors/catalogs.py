"""Secondary catalogs used for discovery, publication evidence and rights evidence.

Each function is documented with the public endpoint it calls. All calls go through `http_get`
(throttled, cached, polite User-Agent). Any failure raises ConnectorError; callers record it as
missing evidence instead of guessing.
"""
from __future__ import annotations

import re
from typing import Optional
from urllib.parse import quote, quote_plus

from ..config import GOOGLE_BOOKS_API_KEY
from .base import Candidate, ConnectorError, Person, http_get, metric

# ---------------------------------------------------------------- Open Library
# Search API: https://openlibrary.org/dev/docs/api/search


def open_library_work(title: str, author: Optional[str]) -> Optional[dict]:
    """Best-matching Open Library work: first_publish_year, edition count, reading-log counts, OCLC ids."""
    params = {"title": _clean_title(title), "limit": 3,
              "fields": "key,title,author_name,first_publish_year,edition_count,want_to_read_count,"
                        "already_read_count,ratings_count,ratings_average,cover_i,oclc,lccn,subject"}
    if author:
        params["author"] = author.split(",")[0]
    data = http_get("https://openlibrary.org/search.json", params=params, timeout=40, cache_ttl=86400 * 7)
    docs = data.get("docs") or []
    if not docs:
        return None
    want = _norm(_clean_title(title))
    docs.sort(key=lambda d: (_norm(d.get("title", "")) != want, -(d.get("edition_count") or 0)))
    d = docs[0]
    d["url"] = f"https://openlibrary.org{d['key']}"
    return d


# ---------------------------------------------------------------- HathiTrust
# Bibliographic API: https://www.hathitrust.org/member-libraries/resources-for-librarians/data-resources/bibliographic-api/
# rightsCode meanings: https://www.hathitrust.org/the-collection/preservation/rights-database/

HATHI_RIGHTS = {
    "pd": "Public domain (worldwide)", "pdus": "Public domain in the United States only",
    "ic": "In copyright", "und": "Undetermined", "icus": "In copyright in the US",
    "op": "Out of print (limited)", "orph": "Orphan work", "cc-by-4.0": "Creative Commons",
}


def hathitrust_rights(oclc: str) -> Optional[dict]:
    data = http_get(f"https://catalog.hathitrust.org/api/volumes/brief/oclc/{quote(str(oclc))}.json",
                    timeout=30, cache_ttl=86400 * 14)
    items = data.get("items") or []
    if not items:
        return None
    codes: dict[str, int] = {}
    for it in items:
        codes[it.get("rightsCode", "?")] = codes.get(it.get("rightsCode", "?"), 0) + 1
    rec = next(iter((data.get("records") or {}).values()), {})
    return {"oclc": oclc, "codes": codes, "record_url": rec.get("recordURL"),
            "publish_dates": rec.get("publishDates", []), "items": len(items),
            "sample_item": items[0].get("itemURL"), "us_rights": items[0].get("usRightsString")}


# ---------------------------------------------------------------- Internet Archive
# Advanced Search API: https://archive.org/advancedsearch.php  (docs: https://archive.org/developers/)

IA_FIELDS = ["identifier", "title", "creator", "year", "date", "downloads", "subject", "licenseurl",
             "possible-copyright-status", "language"]


def internet_archive_search(query: str, rows: int = 25, category: Optional[str] = None) -> list[Candidate]:
    params = [("q", query), ("rows", rows), ("output", "json"), ("sort[]", "downloads desc")]
    params += [("fl[]", f) for f in IA_FIELDS]
    url = "https://archive.org/advancedsearch.php?" + "&".join(f"{k}={quote_plus(str(v))}" for k, v in params)
    data = http_get(url, timeout=40, cache_ttl=86400)
    out = []
    for d in data.get("response", {}).get("docs", []):
        creators = d.get("creator") or []
        creators = creators if isinstance(creators, list) else [creators]
        year = _int(d.get("year")) or _int(str(d.get("date", ""))[:4])
        c = Candidate(
            title=_first(d.get("title")) or d["identifier"], source="internet_archive", source_id=d["identifier"],
            url=f"https://archive.org/details/{d['identifier']}",
            authors=[Person(name=n) for n in creators[:3]],
            subjects=(d.get("subject") if isinstance(d.get("subject"), list) else [d.get("subject")] if d.get("subject") else [])[:12],
            categories=[category] if category else [], pub_year=year,
            pub_year_source="Internet Archive item metadata (year/date field; verify against the scan)" if year else None,
            identifiers={"ia": d["identifier"]},
            flags={"ia_possible_copyright_status": d.get("possible-copyright-status"), "ia_licenseurl": d.get("licenseurl")},
            cover_url=f"https://archive.org/services/img/{d['identifier']}",
            language=_first(d.get("language")),
        )
        if d.get("downloads") is not None:
            c.metrics["ia_downloads_total"] = metric(d["downloads"], "Internet Archive", c.url, "All-time item downloads")
        out.append(c)
    return out


IA_CATEGORY_QUERIES = {
    # Pre-1931 comic strip collections are the most likely to be clear; anything later needs renewal research.
    "Classic comics": 'mediatype:texts AND (subject:"comic strips" OR subject:comics) AND year:[1890 TO 1935]',
    "African folklore": 'mediatype:texts AND subject:(folklore AND africa) AND year:[1850 TO 1930]',
    "Chinese mythology": 'mediatype:texts AND subject:(mythology AND chinese) AND year:[1850 TO 1930]',
}

# ---------------------------------------------------------------- Library of Congress
# JSON API: https://www.loc.gov/apis/json-and-yaml/  (append fo=json to search URLs)


def loc_search(query: str, rows: int = 10) -> list[dict]:
    data = http_get("https://www.loc.gov/books/", params={"q": query, "fo": "json", "c": rows}, timeout=45)
    out = []
    for r in data.get("results", []):
        out.append({"title": _first(r.get("title")), "date": r.get("date"), "url": r.get("url") or r.get("id"),
                    "contributors": r.get("contributor", []), "subjects": r.get("subject", [])[:10]})
    return out


# ---------------------------------------------------------------- Wikisource (MediaWiki Action API)
# https://www.mediawiki.org/wiki/API:Search  — Wikimedia requires an identifying User-Agent.


def wikisource_search(query: str, rows: int = 5) -> list[dict]:
    data = http_get("https://en.wikisource.org/w/api.php",
                    params={"action": "query", "list": "search", "srsearch": query, "format": "json",
                            "srlimit": rows, "srnamespace": 0}, timeout=30)
    return [{"title": s["title"], "url": f"https://en.wikisource.org/wiki/{quote(s['title'].replace(' ', '_'))}",
             "snippet": re.sub(r"<[^>]+>", "", s.get("snippet", ""))} for s in data.get("query", {}).get("search", [])]


# ---------------------------------------------------------------- Google Books
# https://developers.google.com/books/docs/v1/using  — unauthenticated quota is small; set GOOGLE_BOOKS_API_KEY.


def google_books(title: str, author: Optional[str]) -> list[dict]:
    q = f"intitle:{_clean_title(title)}" + (f"+inauthor:{author.split(',')[0]}" if author else "")
    params = {"q": q, "maxResults": 5, "printType": "books"}
    if GOOGLE_BOOKS_API_KEY:
        params["key"] = GOOGLE_BOOKS_API_KEY
    data = http_get("https://www.googleapis.com/books/v1/volumes", params=params, timeout=30, cache_ttl=86400 * 7)
    return [{"id": v["id"], "title": v["volumeInfo"].get("title"), "published": v["volumeInfo"].get("publishedDate"),
             "publisher": v["volumeInfo"].get("publisher"), "url": v["volumeInfo"].get("infoLink"),
             "public_domain": v.get("accessInfo", {}).get("publicDomain")} for v in data.get("items", [])]


# ---------------------------------------------------------------- Standard Ebooks
# Their OPDS/Atom feeds require Patrons Circle access (we observed HTTP 401 without it), so we only build
# a search link for a human to follow. No scraping of the HTML site.


def standard_ebooks_link(title: str) -> str:
    return f"https://standardebooks.org/ebooks?query={quote_plus(_clean_title(title))}"


# ---------------------------------------------------------------- Reference resources (link-only, no API)

REFERENCE_RESOURCES = [
    {"name": "U.S. Copyright Office — Circular 15A, Duration of Copyright",
     "url": "https://www.copyright.gov/circs/circ15a.pdf"},
    {"name": "U.S. Copyright Office — Public Records System (registrations/renewals 1978+)",
     "url": "https://publicrecords.copyright.gov/"},
    {"name": "U.S. Copyright Office — Catalog of Copyright Entries (scans on Internet Archive)",
     "url": "https://archive.org/details/copyrightrecords"},
    {"name": "Stanford Copyright Renewal Database (book renewals 1950–1992 for 1923–1963 works)",
     "url": "https://exhibits.stanford.edu/copyrightrenewals"},
    {"name": "Cornell University Library — Copyright Term and the Public Domain in the United States",
     "url": "https://guides.library.cornell.edu/copyright/publicdomain"},
    {"name": "Duke Center for the Study of the Public Domain — Public Domain Day",
     "url": "https://web.law.duke.edu/cspd/publicdomainday/"},
]


# ---------------------------------------------------------------- helpers

def _clean_title(t: str) -> str:
    t = re.split(r"[;:\n]| or,| Or,", t)[0]
    return re.sub(r"\s+", " ", t).strip()


def _norm(t: str) -> str:
    return re.sub(r"[^a-z0-9]", "", t.lower().removeprefix("the "))


def _first(v):
    return v[0] if isinstance(v, list) and v else v


def _int(v) -> Optional[int]:
    try:
        return int(str(v)[:4])
    except (TypeError, ValueError):
        return None


__all__ = ["open_library_work", "hathitrust_rights", "HATHI_RIGHTS", "internet_archive_search", "IA_CATEGORY_QUERIES",
           "loc_search", "wikisource_search", "google_books", "standard_ebooks_link", "REFERENCE_RESOURCES",
           "ConnectorError"]
