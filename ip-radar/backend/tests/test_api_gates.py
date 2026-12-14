"""API-level tests for human gates, dedupe on ingest, settings validation and tool error handling."""
import pytest
from fastapi.testclient import TestClient

from ipradar import services as sv
from ipradar.api import app
from ipradar.connectors.base import Candidate, Person
from ipradar.db import SessionLocal
from ipradar.models import Story


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _make(title="Frankenstein", gid="84", status="GREEN"):
    with SessionLocal() as s:
        c = Candidate(title=title, source="gutenberg", source_id=gid, url=f"https://www.gutenberg.org/ebooks/{gid}",
                      authors=[Person("Shelley, Mary Wollstonecraft", 1797, 1851)], subjects=["Monsters -- Fiction"],
                      categories=["Classic horror"], pub_year=1818, pub_year_source="test")
        st, created = sv.ingest_candidate(s, c)
        st.copyright_status = status
        s.commit()
        return st.id, created


def test_health(client):
    assert client.get("/api/health").json()["ok"] is True


def test_ingest_dedupes(client):
    a, created_a = _make("Frankenstein; Or, The Modern Prometheus", "84")
    b, created_b = _make("Frankenstein; Or, The Modern Prometheus", "84")
    c, created_c = _make("Frankenstein (Illustrated)", "41445")
    assert created_a and not created_b and not created_c and a == b == c


def test_cannot_approve_non_green(client):
    sid, _ = _make("The Test Restricted Work", "999001", status="YELLOW")
    r = client.post(f"/api/stories/{sid}/actions/approve", json={"reason": "high score"})
    assert r.status_code == 400


def test_production_locked_until_approved(client):
    sid, _ = _make("The Test Clear Work", "999002", status="GREEN")
    r = client.post(f"/api/stories/{sid}/actions/generate_franchise_bible")
    assert r.status_code == 400 and "approved" in r.json()["detail"]
    assert client.post(f"/api/stories/{sid}/actions/approve", json={"reason": "cleared"}).status_code == 200
    r = client.post(f"/api/stories/{sid}/actions/generate_franchise_bible")
    assert r.status_code == 200 and r.json()["queued"]


def test_override_requires_reason(client):
    sid, _ = _make("The Test Override Work", "999003", status="GREY")
    assert client.post(f"/api/stories/{sid}/copyright-override", json={"status": "GREEN", "reason": "ok"}).status_code == 400
    r = client.post(f"/api/stories/{sid}/copyright-override", json={"status": "GREEN", "reason": "Renewal search: no renewal found in 1958-59 CCE."})
    assert r.status_code == 200
    with SessionLocal() as s:
        assert s.get(Story, sid).copyright_status == "GREEN"


def test_weights_validation(client):
    bad = {"copyright_evidence": 50, "audience_demand": 15, "franchise_scalability": 15, "storytelling_potential": 10, "animation_feasibility": 10,
           "viral_potential": 10, "merchandise_potential": 10, "competitive_opportunity": 5, "production_economics": 5}
    assert client.put("/api/settings/scoring_weights", json=bad).status_code == 400


def test_llm_cannot_be_enabled_without_key(client, monkeypatch):
    from ipradar.engines import llm
    monkeypatch.setattr(llm, "available", lambda: False)
    assert client.put("/api/settings/llm", json={"enabled": True}).status_code == 400


def test_duplicate_tasks_are_not_queued(client):
    sid, _ = _make("The Test Queue Work", "999004")
    t1 = client.post(f"/api/stories/{sid}/actions/score").json()["task"]["id"]
    from ipradar import agents as ag
    with SessionLocal() as s:
        t2 = ag.enqueue(s, "score", "story", sid, requested_by="test")
        assert t2.id == t1


def test_unknown_tool_and_bad_input_are_structured_errors(client):
    r = client.post("/api/tools/does_not_exist", json={}).json()
    assert r["ok"] is False
    r = client.post("/api/tools/rank_franchise_opportunities", json={"limit": "many"}).json()
    assert r["ok"] is False and r["error"]


def test_all_19_tools_registered(client):
    names = {t["name"] for t in client.get("/api/tools").json()["tools"]}
    assert len(names) == 19


def test_agents_cannot_approve_production_or_assets(client):
    """Approval tools refuse agent callers, whatever the target."""
    r = client.post("/api/tools/update_production_status", json={"target_type": "asset", "target_id": 1, "status": "approved", "actor": "agent"}).json()
    assert r["ok"] is False
