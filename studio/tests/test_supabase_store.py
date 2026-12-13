"""The Supabase adapter speaks PostgREST's document-table shape (no network: MockTransport)."""
import json

import httpx

from app.db import SupabaseStore


def _store(handler):
    s = SupabaseStore("https://proj.supabase.co", "service-key")
    s.client = httpx.Client(transport=httpx.MockTransport(handler), headers=s.client.headers)
    return s


def test_insert_list_update_request_shapes():
    seen = []

    def handler(req: httpx.Request):
        seen.append(req)
        if req.method == "POST" and req.url.path.endswith("/rpc/studio_patch"):
            body = json.loads(req.content)
            return httpx.Response(200, json={"id": body["rid"], **body["patch"]})
        if req.method == "POST":
            body = json.loads(req.content)
            return httpx.Response(201, json=[{"data": body["data"]}])
        return httpx.Response(200, json=[{"data": {"id": "p1", "status": "qualified"}}])

    s = _store(handler)
    row = s.insert("studio_prospects", {"business_name": "Acme", "status": "new"})
    assert row["business_name"] == "Acme" and row["id"]
    ins = seen[-1]
    assert ins.url.params["select"] == "data"
    assert ins.headers["authorization"] == "Bearer service-key"
    assert set(json.loads(ins.content)) == {"id", "data"}

    rows = s.list("studio_prospects", {"status": "qualified", "industry": ["dental", "spa"]}, order="score", limit=5)
    assert rows == [{"id": "p1", "status": "qualified"}]
    q = seen[-1].url.params
    assert q["data->>status"] == "eq.qualified"
    assert q["data->>industry"] == 'in.("dental","spa")'
    assert q["order"] == "data->score.desc.nullslast" and q["limit"] == "5"

    out = s.update("studio_prospects", "p1", {"status": "contacted"})
    assert out["status"] == "contacted" and "updated_at" in out
    assert json.loads(seen[-1].content)["t"] == "studio_prospects"


def test_errors_surface():
    import pytest
    from app.db import StoreError
    s = _store(lambda req: httpx.Response(500, text="boom"))
    with pytest.raises(StoreError):
        s.get("studio_projects", "x")
