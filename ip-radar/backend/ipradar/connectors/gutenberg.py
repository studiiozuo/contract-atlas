"""Project Gutenberg: the official bulk catalog feed (discovery) + Gutendex (enrichment).

* Catalog: https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv.gz — Gutenberg's documented feed for
  automated use (their robot policy asks crawlers to use feeds, not the website). Downloaded at most daily.
* Per-book RDF: https://www.gutenberg.org/cache/epub/<id>/pg<id>.rdf — Gutenberg's own record with the rights
  statement ("Public domain in the USA."), 30-day download count, summary and cover. Primary enrichment.
* Gutendex: https://gutendex.com — community JSON API over the same data. Used only as a fallback (it is often slow).
"""
from __future__ import annotations

import csv
import xml.etree.ElementTree as ET
import gzip
import io
import re
import time
from typing import Iterable, Optional

import httpx

from ..config import DATA_DIR, OFFLINE, USER_AGENT
from .base import Candidate, ConnectorError, OfflineError, Person, http_get, metric, now_iso

CATALOG_URL = "https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv.gz"
CATALOG_PATH = DATA_DIR / "pg_catalog.csv.gz"
GUTENDEX = "https://gutendex.com/books/"

# Discovery categories -> lower-case substrings matched against Gutenberg subjects + bookshelves.
CATEGORY_RULES: dict[str, list[str]] = {
    "Ancient mythology": ["mythology, greek", "mythology, roman", "mythology, norse", "mythology, classical",
                          "mythology, egyptian", "mythology, celtic"],
    "Chinese mythology": ["mythology, chinese", "folklore -- china", "tales -- china", "legends -- china"],
    "Japanese folklore": ["folklore -- japan", "tales -- japan", "legends -- japan", "mythology, japanese"],
    "African folklore": ["folklore -- africa", "tales -- africa", "folklore -- nigeria", "folklore -- south africa",
                         "folklore -- west africa", "tales -- nigeria"],
    "European fairy tales": ["fairy tales"],
    "American literature": ["category: american literature"],
    "Classic science fiction": ["science fiction"],
    "Horror": ["horror tales", "ghost stories", "gothic fiction", "horror"],
    "Detective stories": ["detective and mystery", "detective fiction", "crime fiction"],
    "Adventure novels": ["adventure stories", "adventure and adventurers", "sea stories"],
    "Historical fiction": ["historical fiction"],
    "Martial arts": ["samurai", "bushido", "martial arts", "knights and knighthood", "swordsmen", "chivalry"],
    "Fantasy": ["fantasy fiction", "fantasy literature"],
    "Comedy": ["humorous stories", "wit and humor", "comedy"],
    "Educational fables": ["fables"],
    "Philosophical stories": ["allegories", "philosophical fiction", "utopias", "parables"],
    "Classic comics": ["comic books, strips", "comic strips", "caricatures and cartoons"],
}
CATEGORIES = list(CATEGORY_RULES)

# A narrative work, not an essay/reference book.
NARRATIVE_MARKERS = ["fiction", "tales", "stories", "legends", "fables", "folklore", "mythology", "fairy",
                     "category: novels", "category: short stories", "category: children", "romances",
                     "comic", "cartoons", "drama"]

_PERSON = re.compile(r"^(?P<name>.*?)(?:,\s*(?P<dates>[^,\[]*\d[^,\[]*))?\s*(?:\[(?P<role>[^\]]+)\])?$")
_YEAR = re.compile(r"(\d{1,4})\??\s*(BCE|BC)?")


def parse_dates(dates: str | None) -> tuple[int | None, int | None]:
    """'1797-1851', '621? BCE-565? BCE', '-1851', '1850-', 'active 1850' -> (birth, death); BCE as negative."""
    if not dates or "active" in dates or "fl." in dates:
        return None, None
    d = dates.strip()
    # split on the hyphen that separates the two dates (not one inside 'BCE')
    m = re.match(r"^(?P<b>[^-]*)-(?P<d>.*)$", d)
    left, right = (m.group("b"), m.group("d")) if m else (d, "")

    def one(x: str) -> int | None:
        y = _YEAR.search(x or "")
        if not y:
            return None
        v = int(y.group(1))
        return -v if y.group(2) else v
    if not m:
        return one(left), None
    return one(left), one(right)


def parse_people(field: str) -> tuple[list[Person], list[Person]]:
    """Split the catalog's Authors field into authors and contributors (translators, illustrators...)."""
    authors, contributors = [], []
    for raw in [p.strip() for p in field.split(";") if p.strip()]:
        m = _PERSON.match(raw)
        name, dates, role = (m.group("name"), m.group("dates"), m.group("role")) if m else (raw, None, None)
        birth, death = parse_dates(dates)
        role_l = (role or "author").lower()
        p = Person(name=name.strip(), birth_year=birth, death_year=death,
                   role="translator" if "translat" in role_l else "illustrator" if "illustrat" in role_l
                   else "editor" if ("editor" in role_l or "compiler" in role_l) else "author" if role_l == "author" else "contributor")
        (authors if p.role == "author" else contributors).append(p)
    if not authors:   # compiled collections (e.g. Andrew Lang's fairy books): the editor stands in as the credited person
        eds = [c for c in contributors if c.role == "editor"]
        if eds:
            authors.append(Person(eds[0].name, eds[0].birth_year, eds[0].death_year, "author"))
    return authors, contributors


def ensure_catalog(max_age_s: int = 86400) -> None:
    if CATALOG_PATH.exists() and time.time() - CATALOG_PATH.stat().st_mtime < max_age_s:
        return
    if OFFLINE:
        if CATALOG_PATH.exists():
            return
        raise OfflineError("offline and no cached Gutenberg catalog")
    try:
        r = httpx.get(CATALOG_URL, timeout=180, follow_redirects=True, headers={"User-Agent": USER_AGENT})
        r.raise_for_status()
        CATALOG_PATH.write_bytes(r.content)
    except httpx.HTTPError as e:
        if CATALOG_PATH.exists():
            return  # use the stale copy rather than fail the scan
        raise ConnectorError(f"Gutenberg catalog download failed: {e}") from e


def iter_catalog(language: str = "en") -> Iterable[dict]:
    ensure_catalog()
    with gzip.open(CATALOG_PATH, "rt", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            if row.get("Type") != "Text":
                continue
            if language and language not in (row.get("Language") or "").split("; "):
                continue
            yield row


def classify(row: dict) -> list[str]:
    hay = f"{row.get('Subjects', '')};{row.get('Bookshelves', '')}".lower()
    if not any(m in hay for m in NARRATIVE_MARKERS):
        return []
    return [c for c, keys in CATEGORY_RULES.items() if any(k in hay for k in keys)]


def row_to_candidate(row: dict, cats: list[str]) -> Candidate:
    authors, contributors = parse_people(row.get("Authors") or "")
    gid = row["Text#"]
    subjects = [s.strip() for s in (row.get("Subjects") or "").split(";") if s.strip()]
    return Candidate(
        title=re.sub(r"\s+", " ", row["Title"]).strip(),
        source="gutenberg", source_id=gid, url=f"https://www.gutenberg.org/ebooks/{gid}",
        authors=authors, contributors=contributors, language=row.get("Language"),
        subjects=subjects, categories=cats,
        identifiers={"gutenberg": gid, "locc": row.get("LoCC")},
        flags={"gutenberg_issued": row.get("Issued"),
               "bookshelves": [b.strip() for b in (row.get("Bookshelves") or "").split(";") if b.strip()]},
    )


def discover(categories: Optional[list[str]] = None, language: str = "en", exclude_ids: set[str] = frozenset(),
             per_category: int = 400) -> list[Candidate]:
    """All catalog rows that match the requested categories (cheap, local). Caller enriches + ranks."""
    wanted = set(categories or CATEGORIES)
    out: dict[str, Candidate] = {}
    counts: dict[str, int] = {}
    for row in iter_catalog(language):
        if row["Text#"] in exclude_ids:
            continue
        cats = [c for c in classify(row) if c in wanted]
        if not cats:
            continue
        if all(counts.get(c, 0) >= per_category for c in cats):
            continue
        for c in cats:
            counts[c] = counts.get(c, 0) + 1
        out[row["Text#"]] = row_to_candidate(row, cats)
    return list(out.values())


NS = {"rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#", "dcterms": "http://purl.org/dc/terms/",
      "pgterms": "http://www.gutenberg.org/2009/pgterms/"}
_PUB_IN = re.compile(r"\b(?:published|written) in (\d{4})\b")


def enrich_rdf(cands: list[Candidate], max_n: int = 200) -> list[Candidate]:
    """Read Gutenberg's per-book RDF for rights, 30-day downloads, summary and cover. Best effort per book."""
    for c in [c for c in cands if c.source == "gutenberg"][:max_n]:
        url = f"https://www.gutenberg.org/cache/epub/{c.source_id}/pg{c.source_id}.rdf"
        try:
            xml = http_get(url, as_json=False, timeout=30, cache_ttl=86400 * 3, retries=1)
            root = ET.fromstring(xml)
        except (ConnectorError, ET.ParseError) as e:
            c.flags["enrich_error"] = str(e)[:200]
            continue
        rights = root.findtext(".//dcterms:rights", default="", namespaces=NS)
        if rights:
            c.flags["gutenberg_rights"] = rights
            c.flags["gutenberg_copyright"] = not rights.lower().startswith("public domain")
        dl = root.findtext(".//pgterms:downloads", namespaces=NS)
        if dl and dl.isdigit():
            c.metrics["gutenberg_downloads_30d"] = metric(int(dl), "Project Gutenberg", url, "Downloads in the last 30 days (book RDF record)")
        summary = root.findtext(".//pgterms:marc520", namespaces=NS)
        if summary:
            c.summary = summary.replace(" (This is an automatically generated summary.)", "")
            c.summary_source = "Project Gutenberg (automatically generated summary)"
            m = _PUB_IN.search(summary)
            if m and not c.pub_year:
                c.flags["summary_pub_year"] = int(m.group(1))
        for f in root.findall(".//pgterms:file", NS):
            about = f.get(f"{{{NS['rdf']}}}about", "")
            if about.endswith(".cover.medium.jpg"):
                c.cover_url = about
                break
    return cands


def enrich(cands: list[Candidate], max_n: int = 200) -> list[Candidate]:
    """RDF first; Gutendex only for books the RDF pass could not read."""
    enrich_rdf(cands, max_n)
    missing = [c for c in cands[:max_n] if c.source == "gutenberg" and "gutenberg_rights" not in c.flags]
    if missing:
        try:
            enrich_gutendex(missing)
        except ConnectorError:
            pass
    return cands


def enrich_gutendex(cands: list[Candidate]) -> list[Candidate]:
    """Batch-read Gutendex for download counts, summaries, cover and Gutenberg's copyright flag."""
    by_id = {c.source_id: c for c in cands if c.source == "gutenberg"}
    ids = list(by_id)
    for i in range(0, len(ids), 8):
        batch = ids[i:i + 8]
        data = http_get(GUTENDEX, params={"ids": ",".join(batch)}, timeout=25, cache_ttl=86400 * 3, retries=0)
        for b in data.get("results", []):
            c = by_id.get(str(b["id"]))
            if not c:
                continue
            url = f"{GUTENDEX}?ids={b['id']}"
            c.metrics["gutenberg_downloads_30d"] = metric(
                b.get("download_count"), "Gutendex", url, "Project Gutenberg downloads in the last 30 days")
            c.flags["gutenberg_copyright"] = b.get("copyright")
            if b.get("summaries"):
                c.summary = b["summaries"][0].replace(" (This is an automatically generated summary.)", "")
                c.summary_source = "Project Gutenberg (automatically generated summary, via Gutendex)"
            cover = (b.get("formats") or {}).get("image/jpeg")
            if cover:
                c.cover_url = cover
            # Gutendex carries author dates too; prefer them when the catalog lacked one.
            for a in b.get("authors", []):
                for p in c.authors:
                    if p.name.split(",")[0] == a["name"].split(",")[0]:
                        p.birth_year = p.birth_year or a.get("birth_year")
                        p.death_year = p.death_year or a.get("death_year")
            c.flags["formats"] = {k: v for k, v in (b.get("formats") or {}).items()
                                  if k.startswith(("text/plain", "text/html", "application/epub"))}
    return cands


def fetch_text(gutenberg_id: str, max_chars: int = 2_000_000) -> tuple[str, str]:
    """Plain-text source for a Gutenberg book. Returns (url, text)."""
    url = f"https://www.gutenberg.org/cache/epub/{gutenberg_id}/pg{gutenberg_id}.txt"
    text = http_get(url, as_json=False, timeout=90, cache_ttl=86400 * 30)
    return url, text[:max_chars]


def lookup(gutenberg_id: str) -> Candidate:
    """Single-book lookup straight from Gutendex (used for manual adds)."""
    data = http_get(GUTENDEX, params={"ids": gutenberg_id}, timeout=60)
    if not data.get("results"):
        raise ConnectorError(f"Gutenberg #{gutenberg_id} not found")
    b = data["results"][0]
    authors = [Person(a["name"], a.get("birth_year"), a.get("death_year")) for a in b["authors"]]
    tr = [Person(a["name"], a.get("birth_year"), a.get("death_year"), "translator") for a in b.get("translators", [])]
    c = Candidate(title=b["title"], source="gutenberg", source_id=str(b["id"]),
                  url=f"https://www.gutenberg.org/ebooks/{b['id']}", authors=authors, contributors=tr,
                  language=(b.get("languages") or [None])[0], subjects=b.get("subjects", []),
                  identifiers={"gutenberg": str(b["id"])}, flags={"bookshelves": b.get("bookshelves", [])})
    row = {"Subjects": ";".join(b.get("subjects", [])), "Bookshelves": ";".join(b.get("bookshelves", []))}
    c.categories = classify(row)
    return enrich([c])[0]
