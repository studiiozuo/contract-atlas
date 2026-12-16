import pytest
from fastapi.testclient import TestClient

from zuo_services.api import RateLimiter, create_app
from zuo_services.config import Settings


@pytest.fixture
def client(tmp_path):
    s = Settings(api_token="test-token", data_dir=tmp_path, rate_limit=3, rate_window=60,
                 allowed_origins=["https://example.test"])
    return TestClient(create_app(s))


def test_health_and_economics(client):
    assert client.get("/health").json()["ok"] is True
    r = client.get("/economics", params={"episodes": 24})
    assert r.status_code == 200 and r.json()["revenue"] == 12000
    assert client.get("/economics", params={"episodes": 0}).status_code == 422


def test_event_accepts_beacon_text_plain(client):
    r = client.post("/analytics/event", content='{"environment":"lab","tier":"high"}',
                    headers={"content-type": "text/plain;charset=UTF-8"})
    assert r.status_code == 202


def test_event_validation_and_rate_limit(client):
    assert client.post("/analytics/event", content='{"environment":"<script>"}').status_code == 422
    assert client.post("/analytics/event", content="x" * 5000).status_code == 413
    codes = [client.post("/analytics/event", content='{"environment":"studio"}').status_code for _ in range(4)]
    assert 429 in codes


def test_summary_requires_token(client):
    client.post("/analytics/event", content='{"environment":"studio"}')
    assert client.get("/analytics/summary").status_code == 401
    assert client.get("/analytics/summary", headers={"Authorization": "Bearer nope"}).status_code == 401
    r = client.get("/analytics/summary", headers={"Authorization": "Bearer test-token"})
    assert r.status_code == 200 and r.json()["environments"]["studio"] == 1


def test_summary_disabled_without_token(tmp_path):
    c = TestClient(create_app(Settings(data_dir=tmp_path)))
    assert c.get("/analytics/summary", headers={"Authorization": "Bearer "}).status_code == 503


def test_events_store_no_identifiers(client, tmp_path):
    client.post("/analytics/event", content='{"environment":"gallery"}')
    text = (tmp_path / "events.jsonl").read_text()
    assert "testclient" not in text and "127.0.0.1" not in text


def test_cors_restricted(client):
    r = client.options("/analytics/event", headers={"Origin": "https://evil.test", "Access-Control-Request-Method": "POST"})
    assert r.headers.get("access-control-allow-origin") != "https://evil.test"


def test_rate_limiter_window():
    rl = RateLimiter(2, 10)
    assert rl.allow("k", 0) and rl.allow("k", 1) and not rl.allow("k", 2)
    assert rl.allow("k", 11.5)
