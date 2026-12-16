import json
from pathlib import Path

from pixelspun import db
from pixelspun.agents.storyboard import cut_points
from pixelspun.providers import registry
from pixelspun.providers.base import ImageRequest


def test_cut_points_on_beats_and_bounded():
    beats = [round(0.5 + i * 0.625, 3) for i in range(100)]   # 96 BPM
    downbeats = beats[::4]
    cuts = cut_points(60.0, beats, downbeats, [0.0, 20.5, 41.0])
    assert cuts[0] == 0.0 and cuts[-1] == 60.0
    lens = [b - a for a, b in zip(cuts, cuts[1:])]
    assert all(1.5 <= L <= 8.0 for L in lens), lens
    inner = cuts[1:-1]
    assert all(min(abs(c - b) for b in beats) < 1e-6 for c in inner)


def _project():
    pid = db.ex("INSERT INTO video_projects(title,aesthetic) VALUES('gate','custom')")
    return db.q1("SELECT * FROM video_projects WHERE id=?", (pid,)) | {"_commercial": False}


def test_zero_cost_gate_refuses_paid_and_emergency_stop(migrated, tmp_path):
    p = _project()
    req = ImageRequest("x", "", 64, 36, 1, tmp_path / "a.jpg")
    # a provider that costs money is refused while max spend is $0
    registry.ADAPTERS["procedural"].info.cost_per_request_usd = 0.05
    try:
        ok, rep = registry.zero_cost_gate("procedural", p, req)
        assert not ok and rep["checks"]["within_budget"] is False
    finally:
        registry.ADAPTERS["procedural"].info.cost_per_request_usd = 0.0
    ok, _ = registry.zero_cost_gate("procedural", p, req)
    assert ok
    db.set_setting("emergency_stop", True)
    try:
        ok, rep = registry.zero_cost_gate("procedural", p, req)
        assert not ok and rep["checks"]["emergency_stop_off"] is False
    finally:
        db.set_setting("emergency_stop", False)


def test_router_falls_back_and_records_refusals(migrated, tmp_path):
    p = _project()
    from pixelspun import config
    req = ImageRequest("a city", "", 320, 180, 7, config.DATA_DIR / "assets" / "t" / "x.jpg", palette=["#000000", "#7c3aed", "#22d3ee"])
    asset = registry.generate_image(p, req)
    assert asset["provider"] == "procedural" and asset["native_ai"] == 0
    refused = db.q("SELECT provider_id, gate_report FROM generation_jobs WHERE project_id=? AND status='refused'", (p["id"],))
    assert {r["provider_id"] for r in refused} >= {"comfyui", "pollinations"}
    assert all("checks" in json.loads(r["gate_report"]) for r in refused)
    assert db.q1("SELECT COALESCE(SUM(cost_usd),0) s FROM generation_jobs WHERE project_id=?", (p["id"],))["s"] == 0


def test_signed_urls(migrated):
    from pixelspun import security
    s = security.sign("media:a/b.mp4", 60)
    assert security.verify("media:a/b.mp4", s["exp"], s["sig"])
    assert not security.verify("media:a/c.mp4", s["exp"], s["sig"])
    assert not security.verify("media:a/b.mp4", s["exp"] - 120, s["sig"])
    tok = security.encrypt_json({"refresh_token": "abc"})
    assert "abc" not in tok and security.decrypt_json(tok) == {"refresh_token": "abc"}


def test_rate_limit_cools_down_and_payment_demand_disqualifies(migrated, tmp_path, monkeypatch):
    """A free-tier rate limit falls through to the next provider and sets a cooldown;
    a payment demand marks the provider not_eligible. Neither ever records spend."""
    from pixelspun import config
    from pixelspun.providers.base import PaymentRequired
    from pixelspun.providers.pollinations import RateLimited
    p = _project()
    allowed = {"pollinations", "huggingface", "procedural"}
    monkeypatch.setattr(registry, "zero_cost_gate",
                        lambda pid, proj, req: (pid in allowed, {"checks": {"test_allow": pid in allowed}}))

    def limited(req):
        raise RateLimited("Free limit reached", retry_after=30)

    def pay(req):
        raise PaymentRequired("402 credits exhausted")

    monkeypatch.setattr(registry.ADAPTERS["pollinations"], "generate_image", limited)
    monkeypatch.setattr(registry.ADAPTERS["huggingface"], "generate_image", pay)
    req = ImageRequest("a city", "", 320, 180, 7, config.DATA_DIR / "assets" / "t" / "rl.jpg",
                       palette=["#000000", "#7c3aed", "#22d3ee"])
    asset = registry.generate_image(p, req)
    assert asset["provider"] == "procedural"
    assert db.get_setting("cooldown:pollinations", 0) > 0
    assert registry.refresh_health("pollinations")["status"] == "rate_limited"
    assert db.q1("SELECT status FROM generation_providers WHERE id='huggingface'")["status"] == "not_eligible"
    assert db.q1("SELECT COALESCE(SUM(cost_usd),0) s FROM generation_jobs WHERE project_id=?", (p["id"],))["s"] == 0
