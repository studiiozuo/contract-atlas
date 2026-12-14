"""Domain services + the 19 callable tools.

Every tool has a Pydantic input schema, returns a JSON-serialisable dict, is logged to
`tool_call_logs`, and raises `ToolError` for expected failures (gates, bad input). The API, the
agent workforce and both MCP servers call tools only through `call_tool`, so the approval gates
live in exactly one place.
"""
from __future__ import annotations

import io
import json
import re
import threading
import time
import zipfile
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable, Literal, Optional

from pydantic import BaseModel, Field, ValidationError, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import settings_store
from .config import DATA_DIR, YOUTUBE_API_KEY
from .connectors import catalogs, gutenberg
from .connectors.base import Candidate, ConnectorError, http_get, metric
from .engines import copyright as cr
from .engines import creative, finance, llm, scoring
from .engines.dedupe import author_key, dedupe_key, title_key
from .events import emit
from .models import (Approval, Author, Character, CopyrightFinding, Edition, Episode, Franchise, IPScore, ProductionAsset,
                     ResearchEvidence, Season, SourceDocument, Story, ToolCallLog, utcnow)

SOURCES_DIR = DATA_DIR / "sources"
SOURCES_DIR.mkdir(parents=True, exist_ok=True)
EXPORTS_DIR = DATA_DIR / "exports"
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)

PIPELINE = ["DISCOVERED", "DEDUPLICATED", "COPYRIGHT_RESEARCHED", "TREND_ANALYZED", "SCORED", "EXECUTIVE_REVIEW",
            "HUMAN_APPROVAL", "FRANCHISE_DEVELOPMENT", "SEASON_DEVELOPMENT", "PRODUCTION_APPROVAL", "ANIMATION",
            "QUALITY_CONTROL", "DISTRIBUTION_APPROVAL"]
EPISODE_STATUSES = ["outline", "scripted", "prompted", "production_approved", "in_production", "rendered", "qc_passed",
                    "distribution_approved", "rejected"]


class ToolError(Exception):
    """Expected failure (approval gate, missing prerequisite, bad id). Message is shown to users."""


def _advance(story: Story, stage: str) -> None:
    if PIPELINE.index(stage) > PIPELINE.index(story.pipeline_stage if story.pipeline_stage in PIPELINE else "DISCOVERED"):
        story.pipeline_stage = stage


def _story(s: Session, story_id: int) -> Story:
    st = s.get(Story, story_id)
    if not st:
        raise ToolError(f"Story {story_id} not found")
    return st


def _franchise(s: Session, fid: int) -> Franchise:
    fr = s.get(Franchise, fid)
    if not fr:
        raise ToolError(f"Franchise {fid} not found")
    return fr


def latest_finding(s: Session, story_id: int, jurisdiction: str = "US") -> Optional[CopyrightFinding]:
    return s.scalars(select(CopyrightFinding).where(CopyrightFinding.story_id == story_id, CopyrightFinding.jurisdiction == jurisdiction)
                     .order_by(CopyrightFinding.id.desc()).limit(1)).first()


def latest_score(s: Session, story_id: int) -> Optional[IPScore]:
    return s.scalars(select(IPScore).where(IPScore.story_id == story_id).order_by(IPScore.id.desc()).limit(1)).first()


def require_production_clearance(s: Session, story: Story) -> None:
    """Production actions need: copyright GREEN (incl. a recorded human override) AND human IP approval."""
    if story.copyright_status != "GREEN":
        raise ToolError(f"Blocked: copyright status is {story.copyright_status}. Production requires a GREEN, evidence-supported finding.")
    if story.approval_state != "approved":
        raise ToolError("Blocked: this IP has not been approved by a human. Approve it on the franchise profile first.")


def story_dict(s: Session, st: Story, full: bool = False) -> dict:
    a = st.author
    d = {
        "id": st.id, "title": st.title, "author": a.name if a else None,
        "author_birth": a.birth_year if a else None, "author_death": a.death_year if a else None,
        "pub_year": st.original_pub_year, "pub_year_source": st.pub_year_source,
        "country_of_origin": st.country_of_origin, "language": st.language,
        "categories": st.categories, "synopsis": st.synopsis, "synopsis_source": st.synopsis_source,
        "cover_url": st.cover_url, "cover_note": st.cover_note, "audiences": st.audiences, "metrics": st.metrics,
        "copyright_status": st.copyright_status, "overall_score": st.overall_score, "score_provisional": st.score_provisional,
        "franchise_potential": st.franchise_potential, "merch_potential": st.merch_potential,
        "est_production_cost": st.est_production_cost, "saturation": st.saturation, "pipeline_stage": st.pipeline_stage,
        "approval_state": st.approval_state, "watchlist": st.watchlist, "is_demo": st.is_demo,
        "discovered_via": st.discovered_via, "discovered_at": st.discovered_at.isoformat() if st.discovered_at else None,
        "source_links": [{"source": e.source, "url": e.url, "title": e.title} for e in st.editions],
        "subjects": st.subjects[:12],
    }
    f = latest_finding(s, st.id)
    d["copyright_confidence"] = f.confidence if f else None
    d["copyright_expires_note"] = f.expires_note if f else None
    if full:
        d["editions"] = [{"id": e.id, "source": e.source, "source_id": e.source_id, "title": e.title, "pub_year": e.pub_year,
                          "translators": e.translators, "illustrators": e.illustrators, "identifiers": e.identifiers,
                          "url": e.url, "flags": e.source_flags, "fetched_at": e.fetched_at.isoformat()} for e in st.editions]
        d["subjects"] = st.subjects
        d["word_count_est"] = st.word_count_est
    return d


# =========================================================================== tool registry

TOOLS: dict[str, dict] = {}


def tool(name: str, input_model: type[BaseModel], description: str, mutates: bool = True):
    def deco(fn: Callable[[Session, Any], dict]):
        TOOLS[name] = {"fn": fn, "input": input_model, "description": description, "mutates": mutates}
        return fn
    return deco


def call_tool(s: Session, name: str, args: Optional[dict] = None, caller: str = "api") -> dict:
    """Validate -> run -> log. Returns {"ok": True, "result": ...} or {"ok": False, "error": ...}."""
    if name not in TOOLS:
        return {"ok": False, "error": f"Unknown tool '{name}'"}
    t0 = time.monotonic()
    args = args or {}
    _drain_usage()
    try:
        params = TOOLS[name]["input"](**args)
    except ValidationError as e:
        _log(s, name, caller, args, False, None, f"Invalid input: {e.errors(include_url=False)}", t0)
        return {"ok": False, "error": "Invalid input", "details": json.loads(e.json(include_url=False))}
    try:
        result = TOOLS[name]["fn"](s, params)
        s.flush()
        usage = _drain_usage()
        _log(s, name, caller, args, True, _summ(result), None, t0, usage)
        return {"ok": True, "result": result, "usage": usage}
    except (ToolError, ConnectorError, llm.LLMUnavailable, ValueError) as e:
        s.rollback()
        _log(s, name, caller, args, False, None, str(e), t0, _drain_usage())
        return {"ok": False, "error": str(e)}


def _summ(r: Any) -> str:
    txt = json.dumps(r, default=str)
    return txt[:500]


def _log(s: Session, name, caller, args, ok, summary, error, t0, usage: Optional[dict] = None):
    u = usage or {}
    s.add(ToolCallLog(tool=name, caller=caller, input=json.loads(json.dumps(args, default=str)), ok=ok,
                      output_summary=summary, error=error, duration_ms=int((time.monotonic() - t0) * 1000),
                      tokens_in=u.get("tokens_in", 0), tokens_out=u.get("tokens_out", 0), cost_usd=u.get("cost_usd", 0.0)))
    s.flush()


# =========================================================================== ingest / dedupe

def _get_or_create_author(s: Session, name: Optional[str], birth, death) -> Optional[Author]:
    if not name:
        return None
    key = author_key(name) + "|" + title_key(name)
    a = s.scalars(select(Author).where(Author.name_key == key)).first()
    if a:
        a.birth_year = a.birth_year or birth
        a.death_year = a.death_year or death
        return a
    a = Author(name=name, name_key=key, birth_year=birth, death_year=death)
    s.add(a)
    s.flush()
    return a


def ingest_candidate(s: Session, c: Candidate, demo: bool = False) -> tuple[Story, bool]:
    """Insert or merge. Returns (story, created). Dedup by edition id first, then by author+title key."""
    ed = s.scalars(select(Edition).where(Edition.source == c.source, Edition.source_id == c.source_id)).first()
    if ed:
        return ed.story, False
    lead = c.authors[0] if c.authors else None
    key = dedupe_key(c.title, lead.name if lead else None)
    st = s.scalars(select(Story).where(Story.dedupe_key == key)).first()
    created = st is None
    if created:
        a = _get_or_create_author(s, lead.name if lead else None, lead.birth_year if lead else None, lead.death_year if lead else None)
        cats = c.categories
        st = Story(title=c.title, title_key=title_key(c.title), dedupe_key=key, author=a, language=c.language,
                   categories=cats, subjects=c.subjects, synopsis=c.summary, synopsis_source=c.summary_source,
                   cover_url=c.cover_url, cover_note="Cover image from the source catalog's PD edition" if c.cover_url else None,
                   metrics=c.metrics, original_pub_year=c.pub_year, pub_year_source=c.pub_year_source,
                   audiences=scoring.audiences_for(cats, c.subjects, None), is_demo=demo, discovered_via=c.source,
                   pipeline_stage="DEDUPLICATED")
        dl = (c.metrics.get("gutenberg_downloads_30d") or {}).get("value")
        st.saturation = scoring.saturation_for(c.title, dl)
        s.add(st)
        s.flush()
    else:
        st.categories = sorted(set(st.categories) | set(c.categories))
        st.metrics = {**c.metrics, **(st.metrics or {})} if c.metrics else st.metrics
        st.synopsis = st.synopsis or c.summary
        st.cover_url = st.cover_url or c.cover_url
    s.add(Edition(story_id=st.id, source=c.source, source_id=c.source_id, title=c.title, pub_year=c.pub_year, language=c.language,
                  translators=[vars(p) for p in c.translators], illustrators=[vars(p) for p in c.illustrators],
                  identifiers=c.identifiers, url=c.url,
                  source_flags={**c.flags, "contributors": [vars(p) for p in c.contributors if p.role in ("editor", "contributor")]}))
    if c.pub_year and c.pub_year_source:
        s.add(ResearchEvidence(story_id=st.id, kind="publication_date", claim=f"Earliest year in {c.source} record: {c.pub_year}",
                               value=str(c.pub_year), source_name=c.source, source_url=c.url, confidence="low"))
    if lead and lead.death_year is not None:
        s.add(ResearchEvidence(story_id=st.id, kind="author_death", claim=f"{lead.name} died {lead.death_year}", value=str(lead.death_year),
                               source_name=f"{c.source} catalog", source_url=c.url, confidence="medium"))
    if "gutenberg_copyright" in c.flags:
        s.add(ResearchEvidence(story_id=st.id, kind="rights_flag",
                               claim=f"Project Gutenberg rights statement: {c.flags.get('gutenberg_rights') or ('copyrighted' if c.flags['gutenberg_copyright'] else 'public domain')}",
                               value=str(c.flags["gutenberg_copyright"]), source_name="Project Gutenberg",
                               source_url=f"https://www.gutenberg.org/ebooks/{c.source_id}", confidence="high"))
    if c.flags.get("summary_pub_year"):
        y = c.flags["summary_pub_year"]
        s.add(ResearchEvidence(story_id=st.id, kind="publication_date", claim=f"Gutenberg's auto-generated summary says first published {y}",
                               value=str(y), source_name="Project Gutenberg summary (machine-generated)",
                               source_url=f"https://www.gutenberg.org/ebooks/{c.source_id}", confidence="low"))
        if created and not st.original_pub_year:
            st.original_pub_year, st.pub_year_source = y, "Project Gutenberg auto-generated summary (low confidence — verify)"
    for k, m in (c.metrics or {}).items():
        s.add(ResearchEvidence(story_id=st.id, kind="metric", claim=f"{k} = {m.get('value')}", value=str(m.get("value")),
                               source_name=m.get("source", c.source), source_url=m.get("url"), confidence="high"))
    s.flush()
    if created:
        emit(s, "story.discovered", f"Discovered “{st.title}”", agent="A01", story_id=st.id, title=st.title,
             categories=st.categories, source=c.source, status=st.copyright_status)
    return st, created


# Story is referenced as relationship `story` on ResearchEvidence via story_id only; set attribute helper:
def _ev(s: Session, story_id: int, **kw) -> ResearchEvidence:
    e = ResearchEvidence(story_id=story_id, **kw)
    s.add(e)
    s.flush()
    return e


# =========================================================================== 1. discover

class DiscoverIn(BaseModel):
    categories: list[str] = Field(default_factory=list, description="Discovery categories; empty = all")
    sources: list[Literal["gutenberg", "internet_archive"]] = Field(default_factory=lambda: ["gutenberg", "internet_archive"])
    limit: int = Field(25, ge=1, le=200, description="Max NEW stories to add")
    min_pub_year: Optional[int] = None
    max_pub_year: Optional[int] = None
    language: str = "en"

    @field_validator("categories")
    @classmethod
    def _cats(cls, v):
        bad = [c for c in v if c not in gutenberg.CATEGORIES]
        if bad:
            raise ValueError(f"Unknown categories {bad}; valid: {gutenberg.CATEGORIES}")
        return v


@tool("discover_public_domain_stories", DiscoverIn,
      "Scan public-domain catalogs (Project Gutenberg catalog + Gutendex, Internet Archive) for new story candidates, "
      "deduplicate against the database and store them with provenance. Returns new story ids.")
def discover_public_domain_stories(s: Session, p: DiscoverIn) -> dict:
    scanner = settings_store.get(s, "scanner")
    limit = min(p.limit, scanner["max_new_per_scan"])
    known = {e.source_id for e in s.scalars(select(Edition).where(Edition.source == "gutenberg"))}
    new_ids, errors, examined = [], [], 0
    cats = p.categories or gutenberg.CATEGORIES
    if "gutenberg" in p.sources:
        try:
            pool = gutenberg.discover(cats, language=p.language, exclude_ids=known)
            # Round-robin across categories so one huge category can't crowd out the rest.
            by_cat: dict[str, list[Candidate]] = {}
            for c in pool:
                by_cat.setdefault(c.categories[0], []).append(c)
            order: list[Candidate] = []
            n_enrich = min(scanner["max_enrich_per_scan"], max(limit * 3, 12))
            while any(by_cat.values()) and len(order) < n_enrich:
                for k in list(by_cat):
                    if by_cat[k]:
                        order.append(by_cat[k].pop(0))
            gutenberg.enrich(order, n_enrich)
            # Prefer works readers actually download (measured), then catalog order.
            order.sort(key=lambda c: -((c.metrics.get("gutenberg_downloads_30d") or {}).get("value") or 0))
            seen_cat: dict[str, int] = {}
            per_cat_cap = max(1, -(-limit // len(cats)))
            for c in order:
                if len(new_ids) >= limit:
                    break
                examined += 1
                if c.flags.get("gutenberg_copyright") is True:
                    continue  # copyrighted-with-permission editions are not candidates
                if p.min_pub_year or p.max_pub_year:
                    lead = c.authors[0] if c.authors else None
                    d = lead.death_year if lead else None
                    if p.max_pub_year and lead and lead.birth_year and lead.birth_year > p.max_pub_year:
                        continue
                    if p.min_pub_year and d is not None and d < p.min_pub_year:
                        continue
                if seen_cat.get(c.categories[0], 0) >= per_cat_cap and len(order) > limit:
                    continue
                st, created = ingest_candidate(s, c)
                if created:
                    seen_cat[c.categories[0]] = seen_cat.get(c.categories[0], 0) + 1
                    new_ids.append(st.id)
        except ConnectorError as e:
            errors.append(f"gutenberg: {e}")
    if "internet_archive" in p.sources and len(new_ids) < limit:
        for cat, q in catalogs.IA_CATEGORY_QUERIES.items():
            if p.categories and cat not in p.categories:
                continue
            try:
                for c in catalogs.internet_archive_search(q, rows=10, category=cat):
                    if len(new_ids) >= limit:
                        break
                    examined += 1
                    if p.max_pub_year and c.pub_year and c.pub_year > p.max_pub_year:
                        continue
                    if p.min_pub_year and c.pub_year and c.pub_year < p.min_pub_year:
                        continue
                    st, created = ingest_candidate(s, c)
                    if created:
                        new_ids.append(st.id)
            except ConnectorError as e:
                errors.append(f"internet_archive/{cat}: {e}")
    scanner["last_scan_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    settings_store.put(s, "scanner", scanner)
    emit(s, "scan.completed", f"Scan finished: {len(new_ids)} new stories ({examined} candidates examined)", agent="A01",
         new=len(new_ids), errors=errors)
    return {"new_story_ids": new_ids, "examined": examined, "errors": errors, "limit_applied": limit}


# =========================================================================== 2. fetch source

class StoryIn(BaseModel):
    story_id: int = Field(..., ge=1)


@tool("fetch_original_source", StoryIn, "Download the original public-domain source text (Project Gutenberg plain text) and store it with provenance.")
def fetch_original_source(s: Session, p: StoryIn) -> dict:
    st = _story(s, p.story_id)
    ed = next((e for e in st.editions if e.source == "gutenberg"), None)
    if not ed:
        links = [e.url for e in st.editions]
        raise ToolError(f"No machine-readable source edition on file. Original records: {links}")
    url, text = gutenberg.fetch_text(ed.source_id)
    path = SOURCES_DIR / f"story_{st.id}_pg{ed.source_id}.txt"
    path.write_text(text, encoding="utf-8")
    body = creative.strip_gutenberg(text)
    st.word_count_est = len(body.split())
    doc = SourceDocument(story_id=st.id, edition_id=ed.id, source="gutenberg", url=url, fmt="text/plain", char_count=len(text),
                         local_path=str(path), excerpt=body[:1500],
                         terms_note="Project Gutenberg license: the PD text may be reused freely; remove the Gutenberg trademark/license "
                                    "header if you redistribute the text commercially.")
    s.add(doc)
    st.audiences = scoring.audiences_for(st.categories, st.subjects, st.word_count_est)
    emit(s, "source.fetched", f"Fetched source text for “{st.title}” (~{st.word_count_est:,} words)", agent="A02", story_id=st.id)
    return {"story_id": st.id, "url": url, "chars": len(text), "word_count_est": st.word_count_est, "local_path": str(path)}


def source_text(s: Session, story_id: int) -> Optional[str]:
    doc = s.scalars(select(SourceDocument).where(SourceDocument.story_id == story_id).order_by(SourceDocument.id.desc())).first()
    if doc and doc.local_path:
        try:
            return open(doc.local_path, encoding="utf-8").read()
        except OSError:
            return None
    return None


# =========================================================================== 3. publication date

@tool("verify_publication_date", StoryIn, "Cross-check the original publication year against Open Library (and Google Books when a key is set); records evidence.")
def verify_publication_date(s: Session, p: StoryIn) -> dict:
    st = _story(s, p.story_id)
    a = st.author
    findings, errors = [], []
    try:
        w = catalogs.open_library_work(st.title, a.name if a else None)
    except ConnectorError as e:
        w, _ = None, errors.append(f"Open Library: {e}")
    if w:
        y = w.get("first_publish_year")
        plausible = y is not None and not (a and a.birth_year and y < a.birth_year + 8) and y <= date.today().year
        posthumous = bool(y and a and a.death_year is not None and y > a.death_year + 1)
        conf = "medium" if plausible and not posthumous else "low"
        _ev(s, st.id, kind="publication_date", claim=f"Open Library first_publish_year = {y}" + (" (after author's death — check)" if posthumous else ""),
            value=str(y), source_name="Open Library", source_url=w["url"], confidence=conf)
        findings.append({"source": "Open Library", "year": y, "plausible": plausible, "url": w["url"]})
        for k, label in (("want_to_read_count", "openlibrary_want_to_read"), ("edition_count", "openlibrary_editions")):
            if w.get(k) is not None:
                st.metrics = {**st.metrics, label: metric(w[k], "Open Library", w["url"])}
        oclcs = (w.get("oclc") or [])[:2]
        st.metrics = {**st.metrics, "_oclc": {"value": oclcs, "source": "Open Library", "url": w["url"]}} if oclcs else st.metrics
        if plausible and (st.original_pub_year is None or y < st.original_pub_year):
            # For lifetime works, the earliest plausible year is the best available estimate of first publication.
            if not posthumous or not (a and a.death_year):
                st.original_pub_year, st.pub_year_source = y, f"Open Library first_publish_year ({w['url']})"
    try:
        for g in catalogs.google_books(st.title, a.name if a else None)[:3]:
            yr = int(g["published"][:4]) if g.get("published", "")[:4].isdigit() else None
            if yr:
                findings.append({"source": "Google Books", "year": yr, "url": g["url"], "public_domain": g.get("public_domain")})
                _ev(s, st.id, kind="publication_date", claim=f"Google Books edition published {yr}" + (" (Google marks this volume public domain)" if g.get("public_domain") else ""),
                    value=str(yr), source_name="Google Books", source_url=g["url"], confidence="low")
    except ConnectorError as e:
        errors.append(f"Google Books: {e}")
    emit(s, "research.pubdate", f"Publication date check for “{st.title}”: {st.original_pub_year or 'unresolved'}", agent="A02", story_id=st.id)
    return {"story_id": st.id, "original_pub_year": st.original_pub_year, "source": st.pub_year_source, "findings": findings, "errors": errors}


# =========================================================================== 4. copyright

class CopyrightIn(StoryIn):
    jurisdiction: Literal["US", "EU", "UK", "CA", "JP", "CN", "AU", "MX"] = "US"
    as_of: Optional[date] = None
    refresh_evidence: bool = True


def build_facts(s: Session, st: Story) -> cr.Facts:
    a = st.author
    eds = st.editions
    # Translators, editors and retellers all add their own copyrightable text to an edition.
    tr = [t for e in eds for t in (e.translators or [])] + \
         [c for e in eds for c in (e.source_flags or {}).get("contributors", []) if c.get("role") in ("editor", "contributor")
          and not (a and c.get("name") == a.name)]
    il = [t for e in eds for t in (e.illustrators or [])]
    gflags = [e.source_flags.get("gutenberg_copyright") for e in eds if "gutenberg_copyright" in (e.source_flags or {})]
    hathi = (st.metrics or {}).get("_hathi", {}).get("value") or {}
    cands = [{"year": int(e.value), "source": e.source_name} for e in _evidence(s, st.id)
             if e.kind == "publication_date" and e.value and e.value.lstrip("-").isdigit() and e.source_name != "Google Books"
             and "after author's death" not in e.claim]
    human = [e for e in _evidence(s, st.id) if e.kind == "publication_date" and e.source_name == "Human reviewer"]
    if human:   # a human-verified date replaces catalog guesses
        cands = [{"year": int(human[-1].value), "source": "Human reviewer"}]
    return cr.Facts(title=st.title, subjects=st.subjects or [], categories=st.categories or [], pub_year=None if cands else st.original_pub_year,
                    pub_year_source=st.pub_year_source, pub_year_candidates=cands, publication_country=st.publication_country,
                    author_name=a.name if a else None, author_death=a.death_year if a else None,
                    translators=tr, illustrators=il, gutenberg_copyright=(False if gflags and all(g is False for g in gflags) else True if True in gflags else None),
                    hathi_codes=hathi, language=st.language, has_source_text=bool(source_text(s, st.id)))


@tool("research_copyright_status", CopyrightIn,
      "Run the copyright investigation for one story in one jurisdiction (default US, current date): publication date, renewal, "
      "restoration, translation, illustration, adaptation, character and trademark checks. Stores a finding + evidence. Not a legal opinion.")
def research_copyright_status(s: Session, p: CopyrightIn) -> dict:
    st = _story(s, p.story_id)
    if p.refresh_evidence:
        if not any(e.kind == "publication_date" and e.source_name == "Open Library" for e in _evidence(s, st.id)):
            verify_publication_date(s, StoryIn(story_id=st.id))
        oclcs = ((st.metrics or {}).get("_oclc") or {}).get("value") or []
        if oclcs and "_hathi" not in (st.metrics or {}):
            codes: dict[str, int] = {}
            for o in oclcs:
                try:
                    h = catalogs.hathitrust_rights(o)
                except ConnectorError:
                    h = None
                if h:
                    for k, v in h["codes"].items():
                        codes[k] = codes.get(k, 0) + v
                    _ev(s, st.id, kind="rights_flag", claim=f"HathiTrust OCLC {o}: {h['codes']} ({h.get('us_rights')})",
                        value=json.dumps(h["codes"]), source_name="HathiTrust", source_url=h.get("record_url"), confidence="medium")
            st.metrics = {**st.metrics, "_hathi": {"value": codes, "source": "HathiTrust", "url": "https://catalog.hathitrust.org"}}
    facts = build_facts(s, st)
    res = cr.analyze(facts, p.as_of or date.today(), p.jurisdiction)
    f = CopyrightFinding(story_id=st.id, jurisdiction=p.jurisdiction, status=res["status"], confidence=res["confidence"],
                         summary=res["summary"], checks=res["checks"] + [{"factor": "_territories", "status": "INFO", "detail": res["territories"], "result": ""}],
                         expires_note=res["expires_note"], as_of=res["as_of"], rule_version=res["rule_version"], determined_by="A02 Copyright Investigator")
    s.add(f)
    for r in res["risks"]:
        if not any(e.kind == r["kind"] and e.claim == r["note"] for e in _evidence(s, st.id)):
            _ev(s, st.id, kind=r["kind"], claim=r["note"], source_name="IP Radar known-risk watchlist (verify)", confidence="low")
    if p.jurisdiction == "US":
        if res.get("pub_year"):
            st.original_pub_year, st.pub_year_source = res["pub_year"], res["pub_year_source"]
        prev = st.copyright_status
        # A human override on record stays in force until a human changes it.
        override = s.scalars(select(CopyrightFinding).where(CopyrightFinding.story_id == st.id, CopyrightFinding.human_reviewed.is_(True))
                             .order_by(CopyrightFinding.id.desc())).first()
        st.copyright_status = override.status if override else res["status"]
        _advance(st, "COPYRIGHT_RESEARCHED")
        if prev != st.copyright_status:
            emit(s, "copyright.status", f"“{st.title}” copyright: {st.copyright_status}", agent="A02", story_id=st.id, status=st.copyright_status)
    s.flush()
    return {"story_id": st.id, "finding_id": f.id, **{k: res[k] for k in ("status", "confidence", "summary", "expires_note", "territories", "jurisdiction", "as_of")},
            "checks": res["checks"], "effective_status": st.copyright_status, "disclaimer": cr.DISCLAIMER}


def _evidence(s: Session, story_id: int) -> list[ResearchEvidence]:
    return list(s.scalars(select(ResearchEvidence).where(ResearchEvidence.story_id == story_id)))


@tool("check_translation_rights", StoryIn, "Check translator credits and dates for the editions on file; flags translations needing clearance.", mutates=False)
def check_translation_rights(s: Session, p: StoryIn) -> dict:
    st = _story(s, p.story_id)
    res = cr.analyze(build_facts(s, st), date.today())
    checks = [c for c in res["checks"] if c["factor"] == "Translation copyright"]
    return {"story_id": st.id, "translators": [t for e in st.editions for t in e.translators], "checks": checks,
            "status": "YELLOW" if any(c["status"] == "YELLOW" for c in checks) else "GREEN" if any(c["status"] == "GREEN" for c in checks) else "n/a"}


@tool("research_trademark_conflicts", StoryIn, "Screen the title and subjects against the known trademark/adaptation watchlist and return USPTO search links.", mutates=False)
def research_trademark_conflicts(s: Session, p: StoryIn) -> dict:
    st = _story(s, p.story_id)
    risks = cr.known_risks_for(build_facts(s, st))
    short = re.split(r"[;:,(]", st.title)[0].strip()
    fr = s.scalars(select(Franchise).where(Franchise.story_id == st.id)).first()
    terms = [short] + ([fr.name] if fr else [])
    return {"story_id": st.id, "known_risks": [{"kind": r["kind"], "severity": r["severity"], "note": r["note"]} for r in risks],
            "search_terms": terms,
            "manual_searches": [{"name": "USPTO Trademark Search", "url": "https://tmsearch.uspto.gov/search/search-information"},
                                {"name": "WIPO Global Brand Database", "url": "https://branddb.wipo.int/"},
                                {"name": "EUIPO eSearch plus", "url": "https://euipo.europa.eu/eSearch/"}],
            "note": "No trademark API is queried automatically (USPTO/WIPO bulk APIs need registration). Run these searches before naming a franchise."}


# =========================================================================== demand / scoring

@tool("analyze_audience_demand", StoryIn, "Refresh measured demand metrics (Gutenberg downloads, Open Library reading-log, YouTube if configured). Never estimates audience size.")
def analyze_audience_demand(s: Session, p: StoryIn) -> dict:
    st = _story(s, p.story_id)
    errors, gid = [], next((e.source_id for e in st.editions if e.source == "gutenberg"), None)
    if gid:
        try:
            c = Candidate(title=st.title, source="gutenberg", source_id=gid, url="")
            gutenberg.enrich([c])
            st.metrics = {**st.metrics, **c.metrics}
        except ConnectorError as e:
            errors.append(f"Gutendex: {e}")
    if "openlibrary_want_to_read" not in st.metrics:
        try:
            verify_publication_date(s, StoryIn(story_id=st.id))
        except ConnectorError as e:
            errors.append(str(e))
    if YOUTUBE_API_KEY:
        try:
            q = re.split(r"[;:(]", st.title)[0] + " animated"
            sr = http_get("https://www.googleapis.com/youtube/v3/search",
                          params={"part": "snippet", "q": q, "type": "video", "order": "viewCount", "maxResults": 5, "key": YOUTUBE_API_KEY},
                          cache_ttl=86400 * 3)
            ids = [i["id"]["videoId"] for i in sr.get("items", [])]
            if ids:
                vs = http_get("https://www.googleapis.com/youtube/v3/videos", params={"part": "statistics,snippet", "id": ",".join(ids), "key": YOUTUBE_API_KEY},
                              cache_ttl=86400 * 3)
                top = max(vs.get("items", []), key=lambda v: int(v["statistics"].get("viewCount", 0)), default=None)
                if top:
                    st.metrics = {**st.metrics, "youtube_top_views": metric(int(top["statistics"]["viewCount"]), "YouTube Data API v3",
                                  f"https://www.youtube.com/watch?v={top['id']}", f"Most-viewed result for '{q}': {top['snippet']['title']}")}
        except ConnectorError as e:
            errors.append(f"YouTube: {e}")
    _advance(st, "TREND_ANALYZED")
    measured = {k: v for k, v in st.metrics.items() if not k.startswith("_")}
    emit(s, "trend.analyzed", f"Demand metrics refreshed for “{st.title}”", agent="A03", story_id=st.id)
    return {"story_id": st.id, "measured_metrics": measured, "errors": errors,
            "missing": [] if YOUTUBE_API_KEY else ["Video-platform demand (set YOUTUBE_API_KEY)"],
            "note": "Metrics are reader-interest proxies from public catalogs; they are not audience-size estimates."}


class ScoreIn(StoryIn):
    weights: Optional[dict[str, float]] = None


@tool("calculate_ip_score", ScoreIn, "Compute the 100-point IP score with per-dimension rationale, evidence, confidence and missing data. Copyright gates eligibility.")
def calculate_ip_score(s: Session, p: ScoreIn) -> dict:
    st = _story(s, p.story_id)
    weights = p.weights or settings_store.get(s, "scoring_weights")
    f = latest_finding(s, st.id)
    risks = [{"kind": e.kind, "note": e.claim} for e in _evidence(s, st.id)
             if e.kind in ("trademark", "character", "adaptation", "translation", "renewal", "sensitivity", "jurisdiction")]
    res = scoring.score_story({"title": st.title, "categories": st.categories, "subjects": st.subjects, "metrics": st.metrics,
                               "copyright_status": st.copyright_status, "copyright_confidence": f.confidence if f else "low",
                               "word_count_est": st.word_count_est, "audiences": st.audiences, "saturation": st.saturation, "risks": risks},
                              weights)
    row = IPScore(story_id=st.id, total=res["total"], weights=res["weights"], dimensions=res["dimensions"], provisional=res["provisional"],
                  eligible=res["eligible"], ineligible_reason=res["ineligible_reason"])
    s.add(row)
    st.overall_score, st.score_provisional = res["total"], res["provisional"]
    st.franchise_potential, st.merch_potential, st.saturation = res["franchise_potential"], res["merch_potential"], res["saturation"]
    eps = settings_store.get(s, "financial_assumptions")["episodes_per_season"]
    st.est_production_cost = scoring.estimate_production_cost(st.categories, eps, settings_store.get(s, "financial_assumptions")["cost_per_episode"])
    _advance(st, "SCORED")
    emit(s, "score.updated", f"“{st.title}” scored {res['total']}{' (provisional)' if res['provisional'] else ''}", agent="A04",
         story_id=st.id, score=res["total"], status=st.copyright_status)
    return {"story_id": st.id, **res}


class RankIn(BaseModel):
    limit: int = Field(25, ge=1, le=500)
    eligible_only: bool = True
    category: Optional[str] = None


@tool("rank_franchise_opportunities", RankIn, "Rank stories by total score. Eligible = copyright GREEN; scores never override copyright.", mutates=False)
def rank_franchise_opportunities(s: Session, p: RankIn) -> dict:
    q = select(Story).where(Story.overall_score.is_not(None))
    if p.eligible_only:
        q = q.where(Story.copyright_status == "GREEN")
    rows = [st for st in s.scalars(q.order_by(Story.overall_score.desc())) if not p.category or p.category in st.categories][:p.limit]
    return {"ranking": [{"rank": i + 1, "story_id": st.id, "title": st.title, "author": st.author.name if st.author else None,
                         "score": st.overall_score, "provisional": st.score_provisional, "copyright_status": st.copyright_status,
                         "saturation": st.saturation, "categories": st.categories} for i, st in enumerate(rows)],
            "eligible_only": p.eligible_only}


# =========================================================================== creative (gated)

def llm_spend_this_month(s: Session) -> float:
    start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return float(s.scalar(select(func.coalesce(func.sum(ToolCallLog.cost_usd), 0.0)).where(ToolCallLog.ts >= start)) or 0.0)


def _llm_allowed(s: Session) -> bool:
    """LLM use costs money: allowed only when the user enabled it in Settings and the monthly budget has room."""
    cfg = settings_store.get(s, "llm")
    if not (cfg["enabled"] and llm.available()):
        return False
    spent = llm_spend_this_month(s)
    if spent + cfg["per_task_max_usd"] > cfg["monthly_budget_usd"]:
        emit(s, "budget.blocked", f"LLM budget reached (${spent:.2f} of ${cfg['monthly_budget_usd']:.2f}); using templates", level="warn", agent="A12")
        return False
    return True


_usage = threading.local()


def _record_usage(u: dict) -> None:
    if not hasattr(_usage, "items"):
        _usage.items = []
    _usage.items.append(u)


def _drain_usage() -> dict:
    items = getattr(_usage, "items", [])
    _usage.items = []
    return {"tokens_in": sum(i.get("tokens_in", 0) for i in items), "tokens_out": sum(i.get("tokens_out", 0) for i in items),
            "cost_usd": round(sum(i.get("cost_usd", 0.0) for i in items), 4)}


def _creative_ctx(s: Session, st: Story, n_segments: int = 18) -> dict:
    d = story_dict(s, st)
    d["risks"] = [{"kind": e.kind, "note": e.claim} for e in _evidence(s, st.id)
                  if e.kind in ("trademark", "character", "adaptation", "translation", "sensitivity", "jurisdiction")]
    d["segments"] = creative.source_segments(source_text(s, st.id), n_segments)
    return d


class FranchiseIn(BaseModel):
    franchise_id: int = Field(..., ge=1)


@tool("generate_franchise_bible", StoryIn, "Create a franchise (bible, world, strategy, distribution plan) for an APPROVED, copyright-GREEN story.")
def generate_franchise_bible(s: Session, p: StoryIn) -> dict:
    st = _story(s, p.story_id)
    require_production_clearance(s, st)
    if not source_text(s, st.id):
        try:
            fetch_original_source(s, StoryIn(story_id=st.id))
        except (ToolError, ConnectorError):
            pass
    ctx = _creative_ctx(s, st)
    use = _llm_allowed(s)
    bible, u = creative.franchise_bible(ctx, use)
    _record_usage(u)
    dist, u2 = creative.distribution(ctx, bible.model_dump(), use)
    _record_usage(u2)
    b = bible.model_dump()
    fr = s.scalars(select(Franchise).where(Franchise.story_id == st.id)).first()
    if fr is None:
        fr = Franchise(story_id=st.id, name=b["franchise_name"], concept=b["adaptation_concept"], target_audience=b["target_audience"])
        s.add(fr)
    fr.name, fr.concept, fr.target_audience = b["franchise_name"], b["adaptation_concept"], b["target_audience"]
    fr.bible = b
    fr.world = {"setting": b["setting"], "rules": b["world_rules"], "locations": b["locations"]}
    fr.strategy = {"season_arcs": b["season_arcs"], "spinoffs": b["spinoffs"], "recommended_episode_count": b["recommended_episode_count"],
                   "production_difficulty": b["production_difficulty"], "sponsorship_categories": b["sponsorship_categories"]}
    fr.distribution = dist.model_dump()
    fr.generated_by = u["generated_by"]
    _advance(st, "FRANCHISE_DEVELOPMENT")
    s.flush()
    emit(s, "franchise.created", f"Franchise bible ready: {fr.name}", agent="A05", franchise_id=fr.id, story_id=st.id)
    return {"franchise_id": fr.id, "name": fr.name, "generated_by": fr.generated_by, "bible": b}


@tool("generate_character_bible", FranchiseIn, "Generate original recurring characters with design briefs, reference prompts and consistency rules.")
def generate_character_bible(s: Session, p: FranchiseIn) -> dict:
    fr = _franchise(s, p.franchise_id)
    st = _story(s, fr.story_id)
    require_production_clearance(s, st)
    out, u = creative.character_bible(_creative_ctx(s, st), fr.bible, _llm_allowed(s))
    _record_usage(u)
    for c in list(fr.characters):
        s.delete(c)
    s.flush()
    ids = []
    for c in out.characters:
        ch = Character(franchise_id=fr.id, name=c.name, role=c.role, source_basis=c.source_basis, original_elements=c.original_elements,
                       design_brief=c.design_brief, reference_prompt=c.reference_prompt,
                       consistency={"silhouette": c.silhouette, "palette": c.palette, "wardrobe": c.wardrobe, "signature_prop": c.signature_prop,
                                    "voice": c.voice, "personality": c.personality, "do_not_use": c.do_not_use, "generated_by": u["generated_by"]})
        s.add(ch)
        s.flush()
        s.add(ProductionAsset(franchise_id=fr.id, character_id=ch.id, kind="character_design", platform="generic", prompt=c.reference_prompt,
                              status="pending_review", notes="Generate the turnaround sheet with this prompt, attach the image URL, then approve."))
        ids.append(ch.id)
    emit(s, "characters.created", f"{len(ids)} character designs ready for review — {fr.name}", agent="A07", franchise_id=fr.id)
    return {"franchise_id": fr.id, "character_ids": ids, "generated_by": u["generated_by"], "characters": [c.model_dump() for c in out.characters]}


class SeasonIn(FranchiseIn):
    episodes: int = Field(18, ge=15, le=20)
    season_number: int = Field(1, ge=1, le=20)


def _chars(fr: Franchise) -> list[dict]:
    return [{"name": c.name, "role": c.role, "design_brief": c.design_brief, "voice": c.consistency.get("voice", "")} for c in fr.characters]


@tool("generate_season_outline", SeasonIn, "Outline a 15–20 episode season of 90-second episodes, one source segment per episode, with continuity.")
def generate_season_outline(s: Session, p: SeasonIn) -> dict:
    fr = _franchise(s, p.franchise_id)
    st = _story(s, fr.story_id)
    require_production_clearance(s, st)
    if not fr.characters:
        generate_character_bible(s, FranchiseIn(franchise_id=fr.id))
        s.refresh(fr)
    out, u = creative.season_outline(_creative_ctx(s, st, p.episodes), fr.bible, _chars(fr), p.episodes, _llm_allowed(s))
    _record_usage(u)
    old = s.scalars(select(Season).where(Season.franchise_id == fr.id, Season.number == p.season_number)).first()
    if old:
        s.delete(old)
        s.flush()
    se = Season(franchise_id=fr.id, number=p.season_number, title=out.title, synopsis=out.synopsis, episode_count=len(out.episodes),
                aspect=settings_store.get(s, "production")["aspect"],
                continuity={"characters": [c.name for c in fr.characters], "generated_by": u["generated_by"]})
    s.add(se)
    s.flush()
    for e in out.episodes:
        s.add(Episode(season_id=se.id, number=e.number, title=e.title, logline=e.logline,
                      beats={"hook": e.hook, "conflict": e.conflict, "development": e.development, "ending": e.ending, "source_passage": e.source_passage},
                      generated_by=u["generated_by"]))
    _advance(st, "SEASON_DEVELOPMENT")
    s.flush()
    emit(s, "season.created", f"Season {se.number} outlined: {len(out.episodes)} episodes — {fr.name}", agent="A06", franchise_id=fr.id, season_id=se.id)
    return {"season_id": se.id, "title": se.title, "episodes": len(out.episodes), "generated_by": u["generated_by"]}


class EpisodeIn(BaseModel):
    episode_id: int = Field(..., ge=1)


def _ep_chain(s: Session, eid: int) -> tuple[Episode, Season, Franchise, Story]:
    ep = s.get(Episode, eid)
    if not ep:
        raise ToolError(f"Episode {eid} not found")
    se = s.get(Season, ep.season_id)
    fr = s.get(Franchise, se.franchise_id)
    return ep, se, fr, s.get(Story, fr.story_id)


@tool("generate_episode_script", EpisodeIn, "Write the full 90-second script: timed scenes, exact dialogue with speakers, shots, camera and sound, thumbnail prompt and caption.")
def generate_episode_script(s: Session, p: EpisodeIn) -> dict:
    ep, se, fr, st = _ep_chain(s, p.episode_id)
    require_production_clearance(s, st)
    outline = {"number": ep.number, "title": ep.title, "logline": ep.logline, **ep.beats}
    out, u = creative.episode_script(_creative_ctx(s, st), fr.bible, _chars(fr), outline, _llm_allowed(s))
    _record_usage(u)
    ep.script = [sc.model_dump() for sc in out.scenes]
    ep.thumbnail_prompt, ep.caption = out.thumbnail_prompt, out.caption + " " + " ".join(h for h in out.hashtags if h not in out.caption)
    ep.duration_sec = max((sc.end_sec for sc in out.scenes), default=90)
    ep.status, ep.generated_by = "scripted", u["generated_by"]
    emit(s, "episode.scripted", f"Script ready: {fr.name} S{se.number}E{ep.number} “{ep.title}”", agent="A06", episode_id=ep.id)
    return {"episode_id": ep.id, "scenes": len(ep.script), "duration_sec": ep.duration_sec, "generated_by": ep.generated_by}


class PromptIn(EpisodeIn):
    platform: Literal["generic", "openart", "higgsfield"] = "generic"


@tool("generate_animation_prompt", PromptIn, "Turn a scripted episode into per-scene copy-ready generation prompts for a platform and queue storyboard frames for review. Never starts paid generation.")
def generate_animation_prompt(s: Session, p: PromptIn) -> dict:
    ep, se, fr, st = _ep_chain(s, p.episode_id)
    require_production_clearance(s, st)
    if not ep.script:
        raise ToolError("Episode has no script yet — generate the script first.")
    prompts = creative.animation_prompts(ep.script, _chars(fr), fr.bible, p.platform, se.aspect)
    ep.prompts = {**(ep.prompts or {}), p.platform: prompts}
    if ep.status == "scripted":
        ep.status = "prompted"
    existing = s.scalars(select(ProductionAsset).where(ProductionAsset.episode_id == ep.id, ProductionAsset.kind == "storyboard",
                                                       ProductionAsset.platform == p.platform)).all()
    for a in existing:
        s.delete(a)
    for pr in prompts:
        s.add(ProductionAsset(franchise_id=fr.id, episode_id=ep.id, kind="storyboard", platform=p.platform, prompt=pr["prompt"],
                              status="pending_review", notes=f"Scene {pr['scene']} · {pr['duration_sec']}s"))
    emit(s, "prompts.ready", f"{len(prompts)} {p.platform} scene prompts ready — {fr.name} E{ep.number}", agent="A08", episode_id=ep.id)
    return {"episode_id": ep.id, "platform": p.platform, "prompts": prompts}


class BudgetIn(BaseModel):
    franchise_id: Optional[int] = None
    overrides: dict[str, float] = Field(default_factory=dict)


@tool("calculate_production_budget", BudgetIn, "Production budget, break-even and conservative/base/aggressive scenarios. Speculative revenue is never booked.", mutates=False)
def calculate_production_budget(s: Session, p: BudgetIn) -> dict:
    a = {**settings_store.get(s, "financial_assumptions"), **p.overrides}
    unknown = set(p.overrides) - set(finance.DEFAULT_ASSUMPTIONS)
    if unknown:
        raise ToolError(f"Unknown assumptions: {sorted(unknown)}")
    res = finance.model(a)
    if p.franchise_id:
        fr = _franchise(s, p.franchise_id)
        st = s.get(Story, fr.story_id)
        mult = scoring.complexity_multiplier(st.categories)
        eps = sum(se.episode_count for se in fr.seasons) or a["episodes_per_season"]
        res["franchise"] = {"franchise_id": fr.id, "name": fr.name, "episodes": eps, "complexity_multiplier": mult,
                            "direct_cost": round(eps * (a["cost_per_episode"] * mult + a["contractor_per_episode"]), 2),
                            "labor_hours": eps * a["labor_hours_per_episode"]}
    return res


@tool("generate_merchandise_concepts", FranchiseIn, "Merchandise concepts built only on the franchise's original assets.")
def generate_merchandise_concepts(s: Session, p: FranchiseIn) -> dict:
    fr = _franchise(s, p.franchise_id)
    st = _story(s, fr.story_id)
    require_production_clearance(s, st)
    out, u = creative.merchandise(_creative_ctx(s, st), fr.bible, _chars(fr), _llm_allowed(s))
    _record_usage(u)
    fr.merchandise = [c.model_dump() for c in out.concepts]
    emit(s, "merch.created", f"{len(out.concepts)} merchandise concepts — {fr.name}", agent="A10", franchise_id=fr.id)
    return {"franchise_id": fr.id, "concepts": fr.merchandise, "generated_by": u["generated_by"]}


# =========================================================================== approvals & status

class SubmitIn(BaseModel):
    target_type: Literal["story", "franchise", "season", "episode", "asset"]
    target_id: int = Field(..., ge=1)
    gate: Literal["ip", "production", "quality_control", "distribution", "asset"]
    note: Optional[str] = None


@tool("submit_for_approval", SubmitIn, "Put an item into the human approval queue. Agents can submit; only humans decide.")
def submit_for_approval(s: Session, p: SubmitIn) -> dict:
    dup = s.scalars(select(Approval).where(Approval.target_type == p.target_type, Approval.target_id == p.target_id, Approval.gate == p.gate,
                                           Approval.decision == "submitted")).first()
    if dup:
        return {"approval_id": dup.id, "status": "already_pending"}
    ap = Approval(target_type=p.target_type, target_id=p.target_id, gate=p.gate, decision="submitted", reason=p.note, decided_by="agent")
    s.add(ap)
    s.flush()
    emit(s, "approval.submitted", f"Awaiting human approval: {p.gate} for {p.target_type} #{p.target_id}", agent="A12", approval_id=ap.id)
    return {"approval_id": ap.id, "status": "pending"}


class StatusIn(BaseModel):
    target_type: Literal["episode", "asset", "season"]
    target_id: int = Field(..., ge=1)
    status: str
    reason: Optional[str] = None
    actor: Literal["human", "agent"] = "agent"
    url: Optional[str] = Field(None, description="For assets: link to the rendered image/video you produced")


@tool("update_production_status", StatusIn, "Move an episode/season/asset through production. Gates: production approval before in_production, QC before distribution; distribution approval is human-only.")
def update_production_status(s: Session, p: StatusIn) -> dict:
    if p.target_type == "asset":
        a = s.get(ProductionAsset, p.target_id)
        if not a:
            raise ToolError("Asset not found")
        if p.status not in ("pending_review", "approved", "rejected", "revise"):
            raise ToolError("Asset status must be pending_review / approved / rejected / revise")
        if p.status in ("approved", "rejected") and p.actor != "human":
            raise ToolError("Only a human can approve or reject an asset")
        if p.status == "revise":
            a.version += 1
        a.status, a.url = p.status, p.url or a.url
        a.notes = (a.notes or "") + (f"\n[{p.status}] {p.reason}" if p.reason else "")
        s.add(Approval(target_type="asset", target_id=a.id, gate="asset", decision=p.status, reason=p.reason, decided_by=p.actor))
        if a.character_id and p.status in ("approved", "rejected"):
            ch = s.get(Character, a.character_id)
            ch.approval_status = p.status
        emit(s, "asset.status", f"Asset #{a.id} ({a.kind}) → {p.status}", agent=None if p.actor == "human" else "A08", asset_id=a.id)
        return {"asset_id": a.id, "status": a.status, "version": a.version}
    if p.target_type == "season":
        se = s.get(Season, p.target_id)
        if not se:
            raise ToolError("Season not found")
        if p.status == "production_approved":
            if p.actor != "human":
                raise ToolError("Production approval is a human decision")
            fr = s.get(Franchise, se.franchise_id)
            require_production_clearance(s, s.get(Story, fr.story_id))
            unscripted = [e.number for e in se.episodes if not e.script]
            if unscripted:
                raise ToolError(f"Episodes without scripts: {unscripted}. Script every episode before approving production.")
            for e in se.episodes:
                if e.status in ("scripted", "prompted"):
                    e.status = "production_approved"
            st = s.get(Story, fr.story_id)
            _advance(st, "PRODUCTION_APPROVAL")
        se.status = p.status
        s.add(Approval(target_type="season", target_id=se.id, gate="production", decision=p.status, reason=p.reason, decided_by=p.actor))
        emit(s, "season.status", f"Season #{se.id} → {p.status}", season_id=se.id)
        return {"season_id": se.id, "status": se.status}
    ep = s.get(Episode, p.target_id)
    if not ep:
        raise ToolError("Episode not found")
    if p.status not in EPISODE_STATUSES:
        raise ToolError(f"Episode status must be one of {EPISODE_STATUSES}")
    cur = ep.status
    if p.status == "in_production" and cur != "production_approved":
        raise ToolError("Blocked: episode needs production approval (approve the season) before animation starts.")
    if p.status == "rendered" and cur != "in_production":
        raise ToolError("Only episodes in production can be marked rendered.")
    if p.status == "qc_passed" and (cur != "rendered" or p.actor != "human"):
        raise ToolError("Quality control is a human review of a rendered episode.")
    if p.status == "distribution_approved" and (cur != "qc_passed" or p.actor != "human"):
        raise ToolError("Distribution approval requires a QC-passed episode and a human decision. Nothing is ever published automatically.")
    if p.status == "production_approved" and p.actor != "human":
        raise ToolError("Production approval is a human decision.")
    ep.status = p.status
    _, se, fr, st = _ep_chain(s, ep.id)
    stage = {"in_production": "ANIMATION", "rendered": "QUALITY_CONTROL", "qc_passed": "QUALITY_CONTROL", "distribution_approved": "DISTRIBUTION_APPROVAL"}.get(p.status)
    if stage:
        _advance(st, stage)
    s.add(Approval(target_type="episode", target_id=ep.id, gate="production" if p.status in ("production_approved", "in_production") else
                   "quality_control" if p.status in ("rendered", "qc_passed") else "distribution", decision=p.status, reason=p.reason, decided_by=p.actor))
    emit(s, "episode.status", f"{fr.name} E{ep.number}: {cur} → {p.status}", episode_id=ep.id)
    return {"episode_id": ep.id, "from": cur, "status": ep.status}


# =========================================================================== exports

def copyright_report_md(s: Session, story_id: int) -> str:
    st = _story(s, story_id)
    f = latest_finding(s, st.id)
    ev = _evidence(s, st.id)
    a = st.author
    L = [f"# Copyright Research Report — {st.title}", "",
         f"> **{cr.DISCLAIMER}**", "",
         f"- **Author:** {a.name if a else 'Anonymous / traditional'}" + (f" ({a.birth_year or '?'}–{a.death_year or '?'})" if a else ""),
         f"- **Original publication year:** {st.original_pub_year or 'not established'}" + (f" — {st.pub_year_source}" if st.pub_year_source else ""),
         f"- **Effective status (US):** **{st.copyright_status}**", f"- **Human IP approval:** {st.approval_state}",
         f"- **Report generated:** {datetime.now(timezone.utc).isoformat(timespec='seconds')}", ""]
    if f:
        L += [f"## Finding #{f.id} — {f.jurisdiction} as of {f.as_of} (rules {f.rule_version})", "",
              f"**Status:** {f.status} · **Confidence:** {f.confidence} · **Determined by:** {f.determined_by}" + (" (human)" if f.human_reviewed else ""), "",
              f.summary, ""]
        if f.expires_note:
            L += [f"**Term note:** {f.expires_note}", ""]
        L += ["| Factor | Status | Detail |", "|---|---|---|"]
        for c in f.checks:
            if c["factor"].startswith("_"):
                continue
            L.append(f"| {c['factor']} | {c['status']} | {str(c['detail']).replace('|', '/')} |")
        terr = next((c["detail"] for c in f.checks if c["factor"] == "_territories"), None)
        if terr:
            L += ["", "## Territories", ""] + [f"- **{k}** ({cr.JURISDICTIONS[k]['name']}): {v}" for k, v in terr.items()]
    else:
        L += ["_No copyright research has been run yet._"]
    others = s.scalars(select(CopyrightFinding).where(CopyrightFinding.story_id == st.id, CopyrightFinding.jurisdiction != "US")
                       .order_by(CopyrightFinding.id.desc())).all()
    seen = set()
    for o in others:
        if o.jurisdiction in seen:
            continue
        seen.add(o.jurisdiction)
        L += ["", f"### {cr.JURISDICTIONS[o.jurisdiction]['name']}: {o.status} ({o.confidence})"]
    L += ["", "## Evidence", "", "| Kind | Claim | Source | Retrieved | Confidence |", "|---|---|---|---|---|"]
    for e in ev:
        if e.kind == "metric":
            continue
        src = f"[{e.source_name}]({e.source_url})" if e.source_url else e.source_name
        L.append(f"| {e.kind} | {e.claim.replace('|', '/')} | {src} | {e.retrieved_at:%Y-%m-%d} | {e.confidence} |")
    L += ["", "## Source records", ""] + [f"- {e.source}: [{e.title}]({e.url})" for e in st.editions]
    L += ["", "## Reference resources", ""] + [f"- [{r['name']}]({r['url']})" for r in catalogs.REFERENCE_RESOURCES]
    L += [f"- [Standard Ebooks search]({catalogs.standard_ebooks_link(st.title)})", "",
          "## Approval history", ""]
    for ap in s.scalars(select(Approval).where(Approval.target_type == "story", Approval.target_id == st.id).order_by(Approval.id)):
        L.append(f"- {ap.created_at:%Y-%m-%d %H:%M} — {ap.gate}: **{ap.decision}** by {ap.decided_by}" + (f" — {ap.reason}" if ap.reason else ""))
    return "\n".join(L)


@tool("export_franchise_package", FranchiseIn, "Build a downloadable ZIP: franchise bible, characters, season scripts, per-platform prompts, budget and the copyright report.")
def export_franchise_package(s: Session, p: FranchiseIn) -> dict:
    fr = _franchise(s, p.franchise_id)
    st = _story(s, fr.story_id)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("README.md", f"# {fr.name}\n\nProduction package exported {datetime.now(timezone.utc):%Y-%m-%d %H:%M UTC} from Public Domain IP Radar.\n"
                                f"Source: {st.title} ({st.author.name if st.author else 'traditional'}). Generated by: {fr.generated_by}.\n\n"
                                "Folders: bible/, characters/, seasons/, prompts/<platform>/, finance/, legal/.\n"
                                "Prompts are copy-ready; this package does not contain rendered video.\n")
        z.writestr("bible/franchise_bible.json", json.dumps(fr.bible, indent=2))
        z.writestr("bible/world.json", json.dumps(fr.world, indent=2))
        z.writestr("bible/strategy.json", json.dumps({**fr.strategy, "distribution": fr.distribution, "merchandise": fr.merchandise}, indent=2))
        z.writestr("characters/characters.json", json.dumps([{"name": c.name, "role": c.role, "design_brief": c.design_brief,
                                                              "reference_prompt": c.reference_prompt, "consistency": c.consistency,
                                                              "approval_status": c.approval_status} for c in fr.characters], indent=2))
        for se in fr.seasons:
            md = [f"# {se.title}", "", se.synopsis, ""]
            for ep in se.episodes:
                md += [f"## E{ep.number:02d} — {ep.title}", f"_{ep.logline}_", ""]
                for sc in ep.script or []:
                    md.append(f"**Scene {sc['scene']} ({sc['start_sec']}–{sc['end_sec']}s) · {sc['shot']} · {sc['camera']}** — {sc['action']}  ")
                    md.append(f"_Sound:_ {sc['sound']}  ")
                    md += [f"**{l['speaker']}:** {l['line']}  " for l in sc["lines"]]
                    md.append("")
                if ep.caption:
                    md += [f"Caption: {ep.caption}", f"Thumbnail prompt: {ep.thumbnail_prompt}", ""]
                for plat, prs in (ep.prompts or {}).items():
                    z.writestr(f"prompts/{plat}/S{se.number:02d}E{ep.number:02d}.json", json.dumps(prs, indent=2))
                    z.writestr(f"prompts/{plat}/S{se.number:02d}E{ep.number:02d}.txt",
                               "\n\n".join(f"SCENE {x['scene']} ({x['duration_sec']}s)\n{x['prompt']}\nNEGATIVE: {x['negative_prompt']}" for x in prs))
            z.writestr(f"seasons/season_{se.number:02d}.md", "\n".join(md))
        z.writestr("finance/budget.json", json.dumps(calculate_production_budget(s, BudgetIn(franchise_id=fr.id)), indent=2, default=str))
        z.writestr("legal/copyright_report.md", copyright_report_md(s, st.id))
    path = EXPORTS_DIR / f"franchise_{fr.id}_{datetime.now():%Y%m%d%H%M%S}.zip"
    path.write_bytes(buf.getvalue())
    emit(s, "export.created", f"Production package exported — {fr.name}", agent="A11", franchise_id=fr.id)
    return {"franchise_id": fr.id, "path": str(path), "bytes": len(buf.getvalue()), "download": f"/api/exports/{path.name}"}


# =========================================================================== human decisions (not agent tools)

def decide_ip(s: Session, story_id: int, decision: str, reason: Optional[str]) -> dict:
    st = _story(s, story_id)
    if decision not in ("approved", "rejected", "needs_research"):
        raise ToolError("decision must be approved / rejected / needs_research")
    if decision == "approved":
        if st.copyright_status != "GREEN":
            raise ToolError(f"Cannot approve: copyright status is {st.copyright_status}. Resolve the research first "
                            "(or record a human copyright override with evidence). A commercial score never overrides copyright.")
    if decision in ("rejected", "needs_research") and not reason:
        raise ToolError("A reason is required")
    st.approval_state = decision
    if decision == "approved":
        _advance(st, "HUMAN_APPROVAL")
    s.add(Approval(target_type="story", target_id=st.id, gate="ip", decision=decision, reason=reason, decided_by="human"))
    for ap in s.scalars(select(Approval).where(Approval.target_type == "story", Approval.target_id == st.id, Approval.decision == "submitted")):
        ap.decision = f"closed:{decision}"
    emit(s, "ip.decision", f"Human decision on “{st.title}”: {decision}", story_id=st.id, decision=decision)
    return {"story_id": st.id, "approval_state": decision}


def override_copyright(s: Session, story_id: int, status: str, reason: str, evidence_url: Optional[str]) -> dict:
    st = _story(s, story_id)
    if status not in ("GREEN", "YELLOW", "RED", "GREY"):
        raise ToolError("Invalid status")
    if not reason or len(reason.strip()) < 15:
        raise ToolError("Overrides need a substantive written reason (15+ characters), e.g. which renewal search was performed")
    f = CopyrightFinding(story_id=st.id, jurisdiction="US", status=status, confidence="human", summary=f"Human override: {reason}",
                         checks=[{"factor": "Human override", "status": status, "detail": reason, "result": evidence_url or ""}],
                         as_of=date.today().isoformat(), rule_version="manual", determined_by="human", human_reviewed=True)
    s.add(f)
    if evidence_url:
        _ev(s, st.id, kind="human_override", claim=reason, source_name="Human reviewer", source_url=evidence_url, confidence="high")
    prev = st.copyright_status
    st.copyright_status = status
    if status != "GREEN" and st.approval_state == "approved":
        st.approval_state = "needs_research"
    s.add(Approval(target_type="story", target_id=st.id, gate="override", decision=f"copyright:{prev}->{status}", reason=reason, decided_by="human"))
    emit(s, "copyright.override", f"Copyright override on “{st.title}”: {prev} → {status}", level="warn", story_id=st.id)
    return {"story_id": st.id, "from": prev, "status": status}


TOOL_NAMES = list(TOOLS)
