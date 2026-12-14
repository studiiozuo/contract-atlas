"""End-to-end creative pipeline with the worker ticked synchronously (offline; template generators, no LLM spend)."""
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from ipradar import agents as ag
from ipradar import services as sv
from ipradar.api import app
from ipradar.connectors.base import Candidate, Person
from ipradar.db import SessionLocal
from ipradar.models import Franchise


def drain(limit=400):
    n = 0
    while ag.WORKER.tick() and n < limit:
        n += 1
    return n


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        c.post("/api/scan/pause")          # keep the scheduler from queueing (offline) scans
        yield c


def test_full_chain(client):
    with SessionLocal() as s:
        st, _ = sv.ingest_candidate(s, Candidate(
            title="The Pipeline Test Tale", source="gutenberg", source_id="999100", url="https://www.gutenberg.org/ebooks/999100",
            authors=[Person("Grimm, Jacob", 1785, 1863)], subjects=["Fairy tales -- Germany"], categories=["European fairy tales"],
            pub_year=1812, pub_year_source="test"))
        st.copyright_status = "GREEN"
        s.commit()
        sid = st.id

    assert client.post(f"/api/stories/{sid}/actions/approve", json={"reason": "test"}).status_code == 200
    assert client.post(f"/api/stories/{sid}/actions/generate_franchise_bible").status_code == 200
    drain()
    with SessionLocal() as s:
        fr = s.query(Franchise).filter_by(story_id=sid).one()
        fid = fr.id
        assert fr.bible and fr.generated_by == "template"
        assert len(fr.characters) >= 3 and fr.merchandise

    assert client.post(f"/api/franchises/{fid}/actions/season", json={"episodes": 15}).status_code == 200
    drain()
    d = client.get(f"/api/franchises/{fid}").json()
    se = d["seasons"][0]
    assert len(se["episodes"]) == 15
    assert all(e["has_script"] for e in se["episodes"])
    assert all("generic" in e["platforms"] for e in se["episodes"])

    ep = client.get(f"/api/episodes/{se['episodes'][0]['id']}").json()
    assert sum(sc["end_sec"] - sc["start_sec"] for sc in ep["script"]) == 90

    eid = ep["id"]
    # Animation cannot start before human production approval.
    assert client.post(f"/api/episodes/{eid}/actions/status", json={"status": "in_production"}).status_code == 400
    assert client.post(f"/api/seasons/{se['id']}/production-approval", json={"reason": "ok"}).status_code == 200
    for status in ("in_production", "rendered", "qc_passed", "distribution_approved"):
        r = client.post(f"/api/episodes/{eid}/actions/status", json={"status": status})
        assert r.status_code == 200, r.text

    # Agents cannot approve visual assets.
    aid = ep["assets"][0]["id"]
    r = client.post("/api/tools/update_production_status", json={"target_type": "asset", "target_id": aid, "status": "approved", "actor": "agent"}).json()
    assert r["ok"] is False and "human" in r["error"]
    assert client.post(f"/api/assets/{aid}/review", json={"decision": "approved"}).status_code == 200

    exp = client.post(f"/api/franchises/{fid}/actions/export").json()
    path = Path(exp["path"])
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
    assert "legal/copyright_report.md" in names and any(n.startswith("prompts/generic/") for n in names)
    assert client.get(exp["download"]).status_code == 200
