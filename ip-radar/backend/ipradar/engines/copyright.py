"""Copyright research engine.

Produces a *research finding*, not a legal opinion. Rules are evaluated against an explicit `as_of`
date so results change automatically on each January 1 (Public Domain Day).

United States (default) — summarised from U.S. Copyright Office Circular 15A and Cornell's
"Copyright Term and the Public Domain" chart:
  * Works published in the US more than 95 years before Jan 1 of the current year are public domain
    (as of 2026: published in 1930 or earlier).
  * Published 1931–1963: protected only if the copyright was renewed. Renewal must be checked.
  * Published 1964–1977: renewal was automatic -> 95 years from publication.
  * Foreign works from 1931+ that were still protected at home on 1 Jan 1996 had US copyright
    RESTORED (URAA, 17 U.S.C. §104A) -> treat as 95 years from publication.
  * Published 1978+: life of the author + 70 years (or 95/120 years for anonymous / works for hire).
  * Translations, illustrations, editorial additions and later adaptations carry their own copyright.
  * Trademarks never expire while in use; a PD story can still have trademarked titles/characters.
"""
from __future__ import annotations

import re

from dataclasses import dataclass, field
from datetime import date
from typing import Optional

RULE_VERSION = "2026.1"
STATUS_ORDER = {"GREEN": 0, "GREY": 1, "YELLOW": 2, "RED": 3}

# Other jurisdictions: life + N years, plus "legacy" death-year cutoffs where an older shorter
# term already released works before a term extension. Simplified — see summaries.
JURISDICTIONS = {
    "US": {"name": "United States", "rule": "publication-based (see engine docstring)",
           "summary": "Published ≥96 years before this Jan 1 → PD. 1931–1963 → depends on renewal. 1964–1977 → 95 years. "
                      "Foreign works restored by URAA. 1978+ → life+70.",
           "url": "https://www.copyright.gov/circs/circ15a.pdf"},
    "EU": {"name": "European Union", "life_plus": 70, "legacy_death_cutoff": None,
           "summary": "Life of the (last surviving) author + 70 years, counted to the end of the calendar year. "
                      "Translators and illustrators are authors of their contributions.",
           "url": "https://eur-lex.europa.eu/eli/dir/2006/116/oj"},
    "UK": {"name": "United Kingdom", "life_plus": 70, "legacy_death_cutoff": None,
           "summary": "Life + 70 years. Special perpetual royalty right for Peter Pan (CDPA 1988 s.301, Great Ormond Street Hospital).",
           "url": "https://www.legislation.gov.uk/ukpga/1988/48/section/12"},
    "CA": {"name": "Canada", "life_plus": 70, "legacy_death_cutoff": 1971,
           "summary": "Life + 70 since 30 Dec 2022, not retroactive: authors who died in 1971 or earlier are PD.",
           "url": "https://laws-lois.justice.gc.ca/eng/acts/c-42/section-6.html"},
    "JP": {"name": "Japan", "life_plus": 70, "legacy_death_cutoff": 1967,
           "summary": "Life + 70 since 30 Dec 2018, not retroactive: authors who died in 1967 or earlier are PD. "
                      "Wartime extensions may apply to some Allied-country works.",
           "url": "https://www.cric.or.jp/english/clj/"},
    "CN": {"name": "China", "life_plus": 50, "legacy_death_cutoff": None,
           "summary": "Life + 50 years for natural persons.", "url": "https://www.wipo.int/wipolex/en/"},
    "AU": {"name": "Australia", "life_plus": 70, "legacy_death_cutoff": 1954,
           "summary": "Life + 70 since 2005, not retroactive: authors who died before 1955 are PD.",
           "url": "https://www.legislation.gov.au/C1968A00063/latest/text"},
    "MX": {"name": "Mexico", "life_plus": 100, "legacy_death_cutoff": None,
           "summary": "Life + 100 years (one of the world's longest terms). Older works may follow earlier, shorter terms — verify.",
           "url": "https://www.wipo.int/wipolex/en/"},
}

# Known non-copyright risks: trademarks, protected later adaptations, character-specific issues and
# sensitivity flags. Keys are matched against lower-case title + subjects. These are research leads,
# not determinations — each must be verified.
KNOWN_RISKS: list[dict] = [
    {"match": ["tarzan"], "kind": "trademark", "severity": "YELLOW",
     "note": "Edgar Rice Burroughs, Inc. holds and enforces TARZAN trademarks; only the earliest books are PD. Clear trademark use for titles and merchandise."},
    {"match": ["zorro", "curse of capistrano"], "kind": "trademark", "severity": "YELLOW",
     "note": "Zorro Productions, Inc. asserts ZORRO trademarks. The 1919 story text is PD; trademark clearance needed for titles/merch."},
    {"match": ["conan the", "conan:"], "kind": "trademark", "severity": "YELLOW",
     "note": "Conan Properties International asserts CONAN trademarks; post-1930 Howard stories need renewal checks."},
    {"match": ["popeye", "thimble theatre"], "kind": "trademark", "severity": "YELLOW",
     "note": "Popeye's 1929 debut is US PD, but King Features holds POPEYE trademarks and later versions remain protected."},
    {"match": ["mickey mouse", "steamboat willie"], "kind": "trademark", "severity": "YELLOW",
     "note": "Only the 1928 Steamboat Willie version is PD; Disney trademarks and later designs remain protected."},
    {"match": ["tintin"], "kind": "character", "severity": "RED",
     "note": "Hergé died 1983: protected in the EU/Belgium until 2054. Moulinsart actively enforces worldwide."},
    {"match": ["batman", "superman", "wonder woman", "captain america", "flash gordon", "the phantom", "dick tracy"],
     "exclude": ["phantom of the opera"], "kind": "character", "severity": "RED",
     "note": "Character owned and actively enforced by its publisher/syndicate (trademarks + post-1930 copyrights)."},
    {"match": ["buck rogers", "armageddon 2419"], "kind": "trademark", "severity": "YELLOW",
     "note": "The 1928 novella is PD, but BUCK ROGERS trademarks are asserted by the Dille Family Trust."},
    {"match": ["anne of green gables"], "kind": "trademark", "severity": "YELLOW",
     "note": "The Anne of Green Gables Licensing Authority holds Canadian trademarks on the name and likeness."},
    {"match": ["peter pan", "peter and wendy"], "kind": "jurisdiction", "severity": "NOTE", "jurisdiction_overrides": {"UK": "YELLOW"},
     "note": "UK: Great Ormond Street Hospital has a perpetual royalty right (CDPA s.301). Disney's designs are protected everywhere."},
    {"match": ["winnie-the-pooh", "pooh"], "kind": "adaptation", "severity": "NOTE",
     "note": "The 1926/1928 books are US PD; Disney's designs (e.g. the red shirt) and trademarks are protected."},
    {"match": ["wizard of oz", "land of oz", " of oz", "ozma"], "kind": "adaptation", "severity": "NOTE",
     "note": "Baum's Oz books are PD; elements created for MGM's 1939 film (e.g. ruby slippers, the film's designs) remain protected."},
    {"match": ["sherlock holmes", "hound of the baskervilles", "study in scarlet", "sign of the four", "valley of fear"],
     "kind": "trademark", "severity": "NOTE",
     "note": "All Holmes stories are US PD (the last entered on 1 Jan 2023). The Conan Doyle Estate has asserted trademarks; avoid estate-style branding."},
    {"match": ["dracula"], "kind": "adaptation", "severity": "NOTE",
     "note": "Universal's 1931 film design (cape, widow's peak, Lugosi likeness) is protected. Design an original look."},
    {"match": ["frankenstein"], "kind": "adaptation", "severity": "NOTE",
     "note": "The flat-head / neck-bolt creature design is Universal's (1931+), protected. The novel describes a different creature."},
    {"match": ["alice's adventures", "through the looking-glass", "pinocchio", "snow white", "cinderella", "sleeping beauty",
               "little mermaid", "jungle book", "hunchback", "notre-dame", "beauty and the beast", "aladdin", "bambi",
               "robin hood", "hercules", "mulan", "rapunzel", "frozen", "snow queen"],
     "kind": "adaptation", "severity": "NOTE",
     "note": "Heavily adapted by Disney: their designs, songs, names they invented and added characters are protected. Adapt from the source text only."},
    {"match": ["journey to the west", "monkey king", "hsi yu chi", "xiyouji"], "kind": "translation", "severity": "NOTE",
     "note": "The 16th-century novel is PD; modern English translations (e.g. Waley 1942, Jenner, Yu, Lovell) are protected. Use a PD translation or commission one."},
    {"match": ["phantom of the opera"], "kind": "adaptation", "severity": "NOTE",
     "note": "Leroux's novel is PD; Andrew Lloyd Webber's musical (music, lyrics, mask design) is protected."},
    {"match": ["lovecraft", "cthulhu"], "kind": "renewal", "severity": "YELLOW",
     "note": "Lovecraft's post-1930 stories have contested renewal status — verify each story individually."},
    {"match": ["fu manchu", "uncle remus", "little black sambo", "ten little"], "kind": "sensitivity", "severity": "NOTE",
     "note": "Source relies on racist caricature. Commercially viable only with substantial reconception and sensitivity review."},
]


@dataclass
class Facts:
    title: str
    subjects: list[str] = field(default_factory=list)
    categories: list[str] = field(default_factory=list)
    pub_year: Optional[int] = None
    pub_year_source: Optional[str] = None
    pub_year_candidates: list[dict] = field(default_factory=list)   # [{year, source}] from independent records
    publication_country: Optional[str] = None   # "US" / "foreign" / None
    author_name: Optional[str] = None
    author_death: Optional[int] = None
    translators: list[dict] = field(default_factory=list)   # [{name, death_year}]
    illustrators: list[dict] = field(default_factory=list)
    gutenberg_copyright: Optional[bool] = None   # Gutendex `copyright` flag of the edition we hold
    hathi_codes: dict = field(default_factory=dict)
    language: Optional[str] = None
    has_source_text: bool = False


def us_cutoff_year(as_of: date) -> int:
    """Latest publication year that is US public domain on `as_of`."""
    return as_of.year - 96


def yr(y: Optional[int]) -> str:
    return "?" if y is None else f"{-y} BCE" if y < 0 else str(y)


def _check(factor: str, status: str, detail: str, result: str = "") -> dict:
    return {"factor": factor, "status": status, "detail": detail, "result": result or status}


def _life_plus_clear(death: Optional[int], j: dict, as_of: date) -> Optional[bool]:
    if death is None:
        return None
    if j.get("legacy_death_cutoff") and death <= j["legacy_death_cutoff"]:
        return True
    return death <= as_of.year - j["life_plus"] - 1


def known_risks_for(facts: Facts) -> list[dict]:
    hay = (facts.title + " | " + " ; ".join(facts.subjects)).lower()
    out = []
    for r in KNOWN_RISKS:
        if any(x in hay for x in r.get("exclude", [])):
            continue
        if any(re.search(r"\b" + re.escape(m) + r"\b", hay) for m in r["match"]):
            out.append(r)
    return out


def analyze(facts: Facts, as_of: Optional[date] = None, jurisdiction: str = "US") -> dict:
    as_of = as_of or date.today()
    cutoff = us_cutoff_year(as_of)
    checks: list[dict] = []
    core_known = True
    expires_note = None

    # 0. Reconcile publication-date evidence. Sources disagree often (catalogs mix up editions); when they
    #    do, use the LATEST plausible year — the conservative choice for a copyright determination.
    death = facts.author_death
    cands = [c for c in facts.pub_year_candidates if c.get("year") is not None
             and not (facts.author_death is not None and facts.author_death > 1500 and c["year"] < facts.author_death - 90)]
    if facts.pub_year is not None and not any(c["year"] == facts.pub_year for c in cands):
        cands.append({"year": facts.pub_year, "source": facts.pub_year_source or "record"})
    if cands:
        ys = sorted(c["year"] for c in cands)
        if ys[-1] - ys[0] > 2:
            pick = max(cands, key=lambda c: c["year"])
            spans = ys[0] <= cutoff < ys[-1]
            checks.append(_check("Publication date conflict", "YELLOW" if spans else "INFO",
                                 "Sources disagree: " + "; ".join(f"{c['year']} ({c['source']})" for c in cands) +
                                 f". Using {pick['year']} (the later, conservative date)." + (" The dates straddle the public-domain cutoff — verify the first edition." if spans else ""),
                                 "Conflict"))
        else:
            pick = min(cands, key=lambda c: c["year"])
        facts.pub_year, facts.pub_year_source = pick["year"], pick["source"]

    # 1. Publication date ---------------------------------------------------------------------------
    py = facts.pub_year
    foreign = facts.publication_country == "foreign"
    if py is not None and py <= cutoff:
        checks.append(_check("Original publication date", "GREEN",
                             f"First published {py} ({facts.pub_year_source or 'source recorded in evidence'}); "
                             f"works published in {cutoff} or earlier are US public domain as of {as_of.isoformat()}.", "Pass"))
    elif py is not None and py <= 1963:
        if foreign:
            checks.append(_check("Copyright restoration (URAA)", "RED",
                                 f"Published {py} outside the US: if still protected in its source country on 1 Jan 1996, US copyright "
                                 f"was restored for 95 years (to end of {py + 95}).", "Likely restored"))
        else:
            checks.append(_check("Copyright renewal", "YELLOW",
                                 f"Published {py} (1931–1963): public domain only if the copyright was NOT renewed in year 28. "
                                 "Search the Catalog of Copyright Entries / Stanford renewal database.", "Renewal search required"))
        expires_note = f"If protected, enters US public domain on 1 Jan {py + 96}."
    elif py is not None and py <= 1977:
        checks.append(_check("Original publication date", "RED", f"Published {py}: protected for 95 years (to end of {py + 95}).", "Protected"))
        expires_note = f"Enters US public domain on 1 Jan {py + 96}."
    elif py is not None:
        checks.append(_check("Original publication date", "RED", f"Published {py} (1978+): life of author + 70 years.", "Protected"))
    else:
        if death is not None and death <= cutoff:
            # Everything published in the author's lifetime predates the cutoff. Posthumous first
            # publication is the residual risk.
            supported = facts.gutenberg_copyright is False or any(c in ("pd", "pdus") for c in facts.hathi_codes)
            checks.append(_check("Original publication date", "GREEN" if supported else "YELLOW",
                                 f"Publication year not yet established, but the author died in {yr(death)} (≤ {cutoff}), so any lifetime "
                                 "publication is PD. Residual risk: posthumous first publication."
                                 + (" Supported by a library/Gutenberg rights determination." if supported else " Confirm the first-publication date."),
                                 "Inferred from author death"))
        elif facts.translators and all(t.get("death_year") is not None and t["death_year"] <= cutoff for t in facts.translators):
            last = max(t["death_year"] for t in facts.translators)
            checks.append(_check("Original publication date", "GREEN" if facts.gutenberg_copyright is False else "YELLOW",
                                 f"Original date unknown (traditional/anonymous source), but this English edition's translator(s) died by {last} "
                                 f"(≤ {cutoff}), so the edition was published by then.", "Inferred from translator death"))
        else:
            core_known = False
            checks.append(_check("Original publication date", "GREY", "No publication date or author death date established.", "Unknown"))

    # A post-cutoff catalog date that contradicts Gutenberg's US clearance of the very edition we hold is usually
    # a catalog matching a later reprint. Do not let it decide RED on its own: route it to human review.
    if py is not None and py > cutoff and facts.gutenberg_copyright is False and (facts.pub_year_source or "") != "Human reviewer":
        for c in checks:
            if c["factor"] in ("Original publication date", "Copyright restoration (URAA)", "Copyright renewal") and c["status"] == "RED":
                c["status"], c["result"] = "YELLOW", "Contradicted"
                c["detail"] += (f" This date ({facts.pub_year_source or 'catalog'}) contradicts Project Gutenberg's US public-domain clearance "
                                "of this edition; catalogs often report a modern reprint's date. Verify the first edition and record it.")
        expires_note = None

    if py is not None and py == cutoff + 1:
        expires_note = f"Enters US public domain on 1 Jan {as_of.year + 1} (upcoming)."

    # 2. Author --------------------------------------------------------------------------------------
    if death is not None:
        checks.append(_check("Author death date", "INFO", f"{facts.author_name or 'Author'} died {yr(death)}.", "Recorded"))
    else:
        checks.append(_check("Author death date", "INFO", f"Death date not recorded for {facts.author_name or 'an anonymous/traditional author'}.", "Unknown"))

    # 3. Library / repository rights determinations -------------------------------------------------
    if facts.gutenberg_copyright is False:
        checks.append(_check("Project Gutenberg clearance", "GREEN",
                             "Project Gutenberg distributes this edition as \"Public domain in the USA\". "
                             "Gutenberg clears each edition against US law before posting.", "Supports PD"))
    elif facts.gutenberg_copyright is True:
        checks.append(_check("Project Gutenberg clearance", "YELLOW",
                             "Gutenberg marks this edition as copyrighted (distributed with permission). It is not PD.", "Copyrighted edition"))
    if facts.hathi_codes:
        pd = sum(v for k, v in facts.hathi_codes.items() if k in ("pd", "pdus"))
        total = sum(facts.hathi_codes.values())
        st = "GREEN" if pd and pd == total else "INFO"
        checks.append(_check("HathiTrust rights determinations", st,
                             f"{pd} of {total} matching HathiTrust volumes are open as public domain ({facts.hathi_codes}). "
                             "Volumes may be different editions.", "Supports PD" if pd else "Mixed / restricted"))

    # 4. Translation ---------------------------------------------------------------------------------
    if facts.translators:
        for t in facts.translators:
            td = t.get("death_year")
            if td is not None and td <= cutoff:
                checks.append(_check("Translation copyright", "GREEN",
                                     f"{t.get('role', 'translator').title()} {t['name']} died {td}: their contribution was published by {td} ≤ {cutoff}.", "Pass"))
            elif facts.gutenberg_copyright is False:
                checks.append(_check("Translation copyright", "GREEN",
                                     f"{t.get('role', 'translator').title()} {t['name']} ({'d. ' + str(td) if td else 'dates unknown'}); this edition is cleared as US PD by Project Gutenberg. "
                                     "Verify before using a different translation.", "Pass (edition-specific)"))
            else:
                checks.append(_check("Translation copyright", "YELLOW",
                                     f"{t.get('role', 'translator').title()} {t['name']}'s text has its own copyright; its publication date is not established.", "Verify"))
    elif facts.language and facts.language != "en":
        checks.append(_check("Translation copyright", "INFO", "Non-English source: any English translation you adapt needs its own clearance.", "Note"))
    else:
        checks.append(_check("Translation copyright", "INFO", "No translator, editor or reteller credited for this edition.", "n/a"))

    # 5. Illustrations -------------------------------------------------------------------------------
    if facts.illustrators:
        names = ", ".join(f"{i['name']}{' (d. ' + str(i['death_year']) + ')' if i.get('death_year') else ''}" for i in facts.illustrators)
        checks.append(_check("Illustration copyright", "INFO",
                             f"Edition illustrated by {names}. Use only illustrations from a PD edition; later illustrated editions are separately protected.", "Note"))
    else:
        checks.append(_check("Illustration copyright", "INFO",
                             "Create original visuals. Do not trace illustrations from modern editions or film adaptations.", "Note"))

    # 6. Trademarks, adaptations, character restrictions, sensitivity --------------------------------
    risks = known_risks_for(facts)
    for r in risks:
        sev = r.get("jurisdiction_overrides", {}).get(jurisdiction, r["severity"])
        label = {"trademark": "Trademark conflict", "adaptation": "Modern adaptation restrictions",
                 "character": "Character-specific restriction", "translation": "Translation copyright",
                 "renewal": "Copyright renewal", "jurisdiction": "Jurisdiction-specific right",
                 "sensitivity": "Content sensitivity"}[r["kind"]]
        checks.append(_check(label, "INFO" if sev == "NOTE" else sev, r["note"], "Known risk"))
    if not any(r["kind"] in ("trademark", "character") for r in risks):
        checks.append(_check("Trademark conflict", "INFO",
                             "No known trademark conflict in the built-in watchlist. Search USPTO (tmsearch.uspto.gov) before "
                             "choosing a franchise title.", "Not screened externally"))

    # 7. Territories -------------------------------------------------------------------------------
    territories = {}
    for code, j in JURISDICTIONS.items():
        if code == "US":
            territories[code] = "clear" if any(c["status"] == "GREEN" and c["factor"] == "Original publication date" for c in checks) else "unclear"
            continue
        deaths = [death] + [t.get("death_year") for t in facts.translators]
        oks = [_life_plus_clear(d, j, as_of) for d in deaths]
        territories[code] = "clear" if all(oks) and None not in oks else "unclear" if None in oks else "protected"
    for r in risks:
        for code, sev in r.get("jurisdiction_overrides", {}).items():
            if sev in ("YELLOW", "RED"):
                territories[code] = "restricted"
    checks.append(_check("Commercial distribution territories", "INFO",
                         "; ".join(f"{k}: {v}" for k, v in territories.items()), "Computed"))

    # Final status ------------------------------------------------------------------------------------
    if jurisdiction != "US":
        j = JURISDICTIONS[jurisdiction]
        state = territories.get(jurisdiction)
        checks.insert(0, _check(f"{j['name']} term", {"clear": "GREEN", "protected": "RED", "restricted": "YELLOW"}.get(state, "GREY"),
                                j["summary"], state or "unknown"))
    statuses = [c["status"] for c in checks if c["status"] in STATUS_ORDER]
    if "RED" in statuses:
        status = "RED"
    elif not core_known and jurisdiction == "US":
        status = "GREY"
    elif "YELLOW" in statuses:
        status = "YELLOW"
    elif "GREY" in statuses:
        status = "GREY"
    else:
        status = "GREEN"

    support = sum([py is not None, facts.gutenberg_copyright is False,
                   any(k in ("pd", "pdus") for k in facts.hathi_codes), death is not None])
    confidence = "high" if support >= 3 else "medium" if support == 2 else "low"
    if status in ("GREY",):
        confidence = "low"

    summary = {
        "GREEN": "Public domain determination for the original text is supported by evidence. Derivative elements (translations, "
                 "illustrations, adaptations, trademarks) are listed below.",
        "YELLOW": "Additional research required before this title can be used commercially.",
        "RED": "Protected or restricted material — not eligible for production.",
        "GREY": "Insufficient information to make a determination.",
    }[status]
    return {"status": status, "confidence": confidence, "summary": summary, "checks": checks, "territories": territories,
            "pub_year": facts.pub_year, "pub_year_source": facts.pub_year_source,
            "expires_note": expires_note, "as_of": as_of.isoformat(), "jurisdiction": jurisdiction, "rule_version": RULE_VERSION,
            "risks": [{"kind": r["kind"], "note": r["note"], "severity": r["severity"]} for r in risks],
            "disclaimer": DISCLAIMER}


DISCLAIMER = ("Automated research summary, not a legal opinion. Copyright status depends on facts (publication history, renewals, "
              "edition, jurisdiction) that automated sources can get wrong. Have an intellectual-property attorney review any title "
              "before commercial production or licensing.")
