"""Test harness: an isolated SQLite store and media dir per test, no external services.

Tests create their own records; nothing here is shipped as application data.
"""
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

EXTERNAL = ["ANTHROPIC_API_KEY", "GOOGLE_PLACES_API_KEY", "WP_BASE_URL", "WC_CONSUMER_KEY", "WC_CONSUMER_SECRET",
            "GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN", "ELEVENLABS_API_KEY", "SUPABASE_URL",
            "SUPABASE_SERVICE_ROLE_KEY"]


@pytest.fixture(autouse=True)
def env(tmp_path, monkeypatch):
    for k in EXTERNAL:
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("LOCAL_DB_PATH", str(tmp_path / "t.sqlite3"))
    monkeypatch.setenv("LOCAL_MEDIA_DIR", str(tmp_path / "media"))
    monkeypatch.setenv("FOUNDER_PASSWORD", "founder-pass-123")
    monkeypatch.setenv("ASSISTANT_PASSWORD", "assistant-pass-123")
    monkeypatch.setenv("AUTH_SECRET", "x" * 40)
    monkeypatch.setenv("CRON_SECRET", "cron-secret")
    monkeypatch.setenv("WC_WEBHOOK_SECRET", "wh-secret")
    monkeypatch.setenv("WP_PLUGIN_SECRET", "plugin-secret")
    monkeypatch.setenv("PUBLIC_BASE_URL", "http://testserver")
    from app import config, db
    from app.main import _hits
    config.reload_settings()
    db.set_store(None)
    _hits.clear()
    from app.catalog import seed_catalog
    seed_catalog()
    yield tmp_path
    db.set_store(None)


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        yield c


@pytest.fixture
def founder(client):
    r = client.post("/api/auth/login", json={"password": "founder-pass-123"})
    assert r.status_code == 200
    return client


@pytest.fixture
def store():
    from app.db import get_store
    return get_store()


def reachable_evidence(**over):
    ev = {"reachable": True, "final_url": "https://tacos.test/", "pages": ["https://tacos.test/"],
          "emails": [{"value": "hello@tacos.test", "source": "https://tacos.test/contact", "same_domain": True}],
          "phones": [{"value": "(512) 555-0134", "digits": "5125550134", "source": "https://tacos.test/"}],
          "has_contact_form": True, "video": [], "social": {"instagram": {"url": "https://instagram.com/t", "source": "x"}},
          "pixels": [{"name": "meta_pixel", "source": "x"}],
          "promotions": [{"text": "Taco Tuesday special: 20% off", "source": "https://tacos.test/specials"}],
          "copyright_year": 2026, "title": "Tacos Test", "description": None}
    ev.update(over)
    return ev
