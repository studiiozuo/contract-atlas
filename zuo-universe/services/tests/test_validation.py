import json

from conftest import THEME
from zuo_services.validation import scan_secrets, validate


def _seed(*items):
    return {"version": 1, "items": list(items)}


def test_shipped_seed_has_no_errors():
    issues = validate(json.loads((THEME / "data" / "seed.json").read_text()))
    assert [i for i in issues if i.level == "error"] == []


def test_detects_secrets_and_bad_values():
    bad = _seed(
        {"type": "zuo_agent", "slug": "a", "title": "A", "fields": {"reality": "real", "connects_to": "ghost",
                                                                  "integrations": "key sk-abcdefghijklmnopqrstuvwxyz123"}},
        {"type": "zuo_skill", "slug": "s", "title": "S", "fields": {"score": 140, "evidence_link": "javascript:alert(1)"}},
        {"type": "zuo_timeline", "slug": "t", "title": "T", "fields": {"verified": "1", "era": "Early days"}},
        {"type": "zuo_skill", "slug": "s", "title": "dup", "fields": {"score": 1}},
    )
    msgs = " | ".join(i.message for i in validate(bad))
    for needle in ("possible secret", "reality=", "connects_to unknown", "score must", "https URL",
                   "verified entry needs", "duplicate slug"):
        assert needle in msgs, needle


def test_unknown_type_rejected():
    issues = validate(_seed({"type": "post", "slug": "x", "title": "X"}))
    assert issues and issues[0].level == "error"


def test_secret_scanner():
    assert scan_secrets("AKIAABCDEFGHIJKLMNOP")
    assert scan_secrets("password = hunter22")
    assert not scan_secrets("A normal sentence about passwords.")
