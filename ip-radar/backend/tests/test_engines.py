"""Pure-function tests: copyright rules, scoring, dedupe, finance. No network, no DB."""
from datetime import date

import pytest

from ipradar.engines import copyright as cr
from ipradar.engines import dedupe, finance, scoring

AS_OF = date(2026, 12, 14)


def facts(**kw):
    base = dict(title="Test Work", author_name="Doe, Jane")
    base.update(kw)
    return cr.Facts(**base)


# ------------------------------------------------------------------ copyright

def test_us_cutoff_moves_every_january():
    assert cr.us_cutoff_year(date(2026, 6, 1)) == 1930
    assert cr.us_cutoff_year(date(2027, 1, 1)) == 1931


def test_pre_cutoff_publication_is_green():
    r = cr.analyze(facts(pub_year=1886, pub_year_source="test", author_death=1894, gutenberg_copyright=False), AS_OF)
    assert r["status"] == "GREEN"
    assert "not a legal opinion" in r["disclaimer"].lower()


def test_renewal_window_needs_review():
    r = cr.analyze(facts(pub_year=1940, pub_year_source="test", author_death=1990, publication_country="US"), AS_OF)
    assert r["status"] == "YELLOW"


def test_post_1963_is_red():
    r = cr.analyze(facts(pub_year=1970, pub_year_source="test", author_death=2001), AS_OF)
    assert r["status"] == "RED"


def test_no_dates_is_grey():
    r = cr.analyze(facts(), AS_OF)
    assert r["status"] == "GREY"


def test_conflicting_dates_take_later_year():
    r = cr.analyze(facts(pub_year_candidates=[{"year": 1875, "source": "a"}, {"year": 1886, "source": "b"}], author_death=1894), AS_OF)
    assert r["pub_year"] == 1886
    assert any(c["factor"] == "Publication date conflict" for c in r["checks"])


def test_bce_works_are_handled_conservatively():
    # Author death alone (no publication date) leaves residual risk (posthumous/modern editions): review needed...
    r = cr.analyze(facts(title="Fables", author_name="Aesop", author_death=-564), AS_OF)
    assert r["status"] == "YELLOW"
    # ...and an independent clearance (Gutenberg's US public-domain flag) corroborates it to GREEN, medium confidence.
    r = cr.analyze(facts(title="Fables", author_name="Aesop", author_death=-564, gutenberg_copyright=False), AS_OF)
    assert (r["status"], r["confidence"]) == ("GREEN", "medium")


def test_modern_translation_flagged():
    r = cr.analyze(facts(pub_year=1200, pub_year_source="test", translators=[{"name": "Modern, T.", "death_year": 1990}]), AS_OF)
    assert r["status"] != "GREEN"
    assert any("ranslat" in c["factor"] for c in r["checks"])


def test_character_trademarks_block():
    r = cr.analyze(facts(title="Tintin in the Land of the Soviets", pub_year=1930, pub_year_source="t", author_death=1983), AS_OF)
    assert r["status"] == "RED"


def test_watchlist_uses_word_boundaries_and_exclusions():
    names = lambda t: [r["match"][0] for r in cr.known_risks_for(facts(title=t))]   # noqa: E731
    assert "batman" not in names("The Phantom of the Opera")
    assert "batman" in names("The Phantom")
    assert names("Supermanual") == []


def test_other_jurisdiction_life_plus_70():
    eu = cr.analyze(facts(pub_year=1910, pub_year_source="t", author_death=1960), AS_OF, jurisdiction="EU")
    assert eu["status"] != "GREEN"      # 1960 + 70 = 2030
    eu2 = cr.analyze(facts(pub_year=1910, pub_year_source="t", author_death=1940), AS_OF, jurisdiction="EU")
    assert eu2["status"] == "GREEN"


# ------------------------------------------------------------------ scoring

STORY = {"title": "Frankenstein", "categories": ["Classic horror"], "subjects": ["Monsters -- Fiction"], "metrics": {},
         "copyright_status": "GREEN", "copyright_confidence": "high", "word_count_est": 75000, "audiences": ["adult"], "risks": []}


def test_weights_must_total_100():
    bad = dict(scoring.DEFAULT_WEIGHTS, copyright_evidence=25)
    with pytest.raises(ValueError):
        scoring.score_story(STORY, bad)


def test_default_weights_total_100_and_score_in_range():
    assert sum(scoring.DEFAULT_WEIGHTS.values()) == 100
    r = scoring.score_story(STORY)
    assert 0 <= r["total"] <= 100
    assert abs(sum(d["points"] for d in r["dimensions"]) - r["total"]) < 0.2
    for d in r["dimensions"]:
        assert d["basis"] in ("measured", "derived", "assessed")
        assert d["rationale"] and d["confidence"]


def test_missing_measured_data_is_provisional():
    assert scoring.score_story(STORY)["provisional"] is True


def test_score_never_makes_restricted_work_eligible():
    r = scoring.score_story({**STORY, "copyright_status": "RED", "copyright_confidence": "high"})
    assert r["eligible"] is False and r["ineligible_reason"]
    y = scoring.score_story({**STORY, "copyright_status": "YELLOW"})
    assert y["eligible"] is False


# ------------------------------------------------------------------ dedupe

def test_dedupe_key_merges_editions():
    a = dedupe.dedupe_key("The Strange Case of Dr. Jekyll and Mr. Hyde", "Stevenson, Robert Louis")
    b = dedupe.dedupe_key("Strange Case of Dr Jekyll and Mr Hyde (Illustrated)", "Robert Louis Stevenson")
    assert a == b
    assert dedupe.dedupe_key("Dracula", "Stoker, Bram") != dedupe.dedupe_key("Dracula's Guest", "Stoker, Bram")


# ------------------------------------------------------------------ finance

def test_finance_defaults_match_brief():
    a = finance.DEFAULT_ASSUMPTIONS
    assert a["cost_per_episode"] == 100 and a["labor_hours_per_episode"] == 1 and a["client_revenue_per_episode"] == 500
    assert a["founder_salary_target"] == 150000 and 15 <= a["episodes_per_season"] <= 20


def test_booked_separate_from_speculative():
    m = finance.model(finance.DEFAULT_ASSUMPTIONS)
    assert m["booked"]["revenue"] == 0          # nothing signed by default
    assert m["scenarios"]["base"]["speculative_revenue"] >= 0
    assert m["scenarios"]["conservative"]["total_revenue"] <= m["scenarios"]["base"]["total_revenue"] <= m["scenarios"]["aggressive"]["total_revenue"]
    m2 = finance.model({**finance.DEFAULT_ASSUMPTIONS, "booked_client_episodes": 10})
    assert m2["booked"]["revenue"] == 5000


def test_break_even_respects_throughput():
    m = finance.model({**finance.DEFAULT_ASSUMPTIONS, "max_episodes_per_month": 10})
    assert m["break_even"]["feasible_within_throughput"] is False


def test_late_catalog_date_contradicting_gutenberg_goes_to_review():
    r = cr.analyze(facts(title="Japanese Fairy Tales", pub_year_candidates=[{"year": 2002, "source": "Open Library"}], gutenberg_copyright=False), AS_OF)
    assert r["status"] == "YELLOW"
    r = cr.analyze(facts(pub_year=2002, pub_year_source="Human reviewer", gutenberg_copyright=False), AS_OF)
    assert r["status"] == "RED"
