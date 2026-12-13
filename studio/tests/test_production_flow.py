import subprocess
from pathlib import Path

import pytest


def _project(store, **over):
    p = {"order_id": "o1", "package_id": "growth", "title": "Tacos — Growth (30s)", "customer_email": "ana@tacos.test",
         "duration_seconds": 8, "revisions_allowed": 2, "revisions_used": 0, "formats": ["16:9", "9:16"],
         "extra_formats": 0, "includes_voiceover": True, "includes_subtitles": True, "includes_storyboard": False,
         "stage": "onboarding", "stage_history": [], "production_budget_usd": 50.0, "budget_approved": False,
         "price_allocated_usd": 399.0}
    p.update(over)
    from app.auth import new_portal_token
    raw, h = new_portal_token()
    row = store.insert("studio_projects", {**p, "portal_token_hash": h})
    return row, raw


def test_portal_onboarding_requires_permission(client, store):
    proj, tok = _project(store)
    assert client.get(f"/api/portal/{tok}").json()["onboarding_open"]
    r = client.post(f"/api/portal/{tok}/onboarding", json={"answers": {"marketing_objective": "More bookings"},
                                                            "permissions_confirmed": False, "formats": ["16:9"]})
    assert r.status_code == 409
    r = client.post(f"/api/portal/{tok}/onboarding", json={"answers": {"marketing_objective": "More bookings",
                                                                        "call_to_action": "Order online"},
                                                            "permissions_confirmed": True, "formats": ["16:9", "1:1", "9:16"]})
    assert r.status_code == 200
    p = store.get("studio_projects", proj["id"])
    assert p["stage"] == "script" and p["formats"] == ["16:9", "9:16"]  # 1:1 not purchased
    brief = store.list("studio_documents", {"project_id": proj["id"], "kind": "brief"})[0]
    assert brief["content"]["objective"] == "More bookings"
    assert any("Missing" in q for q in brief["content"]["open_questions"])
    assert client.get("/api/portal/not-a-token").status_code == 404


def test_script_validation():
    from app.agents.production import validate_script
    good = {"lines": [{"start": 0, "end": 4, "voiceover": "Hungry? Fresh tacos daily.", "on_screen_text": "", "visual": ""},
                      {"start": 4, "end": 8, "voiceover": "Order online now.", "on_screen_text": "", "visual": ""}]}
    assert validate_script(good, 8, True) == []
    long = {"lines": [{"start": 0, "end": 8, "voiceover": " ".join(["word"] * 40), "on_screen_text": "", "visual": ""}]}
    assert any("words" in p for p in validate_script(long, 8, True))
    short = {"lines": [{"start": 0, "end": 5, "voiceover": "", "on_screen_text": "x", "visual": ""}]}
    assert any("must run" in p for p in validate_script(short, 8, False))


def _approved_storyboard(store, project_id, scenes):
    return store.insert("studio_documents", {"project_id": project_id, "kind": "storyboard", "version": 1,
                                             "status": "approved", "source": "test",
                                             "content": {"style_guide": "flat 2D", "scenes": scenes}})


SCENES = [{"number": 1, "duration": 4, "render_kind": "video", "generation_prompt": "taco hero"},
          {"number": 2, "duration": 4, "render_kind": "image", "generation_prompt": "storefront"}]


def test_render_gates_and_budget(founder, store):
    proj, _ = _project(store, stage="storyboard_approval")
    # No storyboard → gate.
    r = founder.post(f"/api/projects/{proj['id']}/renders")
    assert r.status_code == 409 and "storyboard" in r.json()["error"].lower()
    _approved_storyboard(store, proj["id"], SCENES)
    r = founder.post(f"/api/projects/{proj['id']}/renders")
    assert r.status_code == 409 and "budget" in r.json()["error"].lower()
    store.update("studio_projects", proj["id"], {"budget_approved": True})
    # Rates not configured → refuses to guess costs.
    r = founder.post(f"/api/projects/{proj['id']}/renders")
    assert r.status_code == 409 and "rates" in r.json()["error"].lower()
    founder.put("/api/settings", json={"rates": {"higgsfield_usd_per_credit": 0.05, "higgsfield_credits_per_video_second": 100,
                                                 "higgsfield_credits_per_image": 10}})
    # 4s video = 400 credits = $20; image = $0.50 → $20.50 fits the $50 budget.
    r = founder.post(f"/api/projects/{proj['id']}/renders")
    assert r.status_code == 200 and r.json()["estimate_usd"] == pytest.approx(20.5)
    # Make it exceed: budget $10.
    store.update("studio_projects", proj["id"], {"production_budget_usd": 10.0})
    r = founder.post(f"/api/projects/{proj['id']}/renders")
    assert r.status_code == 402


def test_manual_stage_skip_is_blocked(founder, store):
    proj, _ = _project(store, stage="script")
    r = founder.post(f"/api/projects/{proj['id']}/stage", json={"stage": "animation"})
    assert r.status_code == 409


def test_operating_budget_enforced(store):
    from app.core import BudgetExceeded, check_operating_budget, record_ledger
    from app.db import put_setting
    put_setting("monthly_operating_budget_usd", 5.0)
    record_ledger("cost_ai", 4.0, description="x")
    check_operating_budget(0.9, "ok")
    with pytest.raises(BudgetExceeded):
        check_operating_budget(1.5, "too much")
    # Customer-funded project costs don't consume the operating budget.
    record_ledger("cost_generation", 100.0, description="y", project_id="p1")
    check_operating_budget(0.9, "still ok")


def _media(tmp: Path):
    def ff(*args):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)
    ff("-f", "lavfi", "-i", "testsrc=size=1280x720:rate=24", "-t", "4", str(tmp / "s1.mp4"))
    ff("-f", "lavfi", "-i", "color=c=orange:size=1024x1024", "-frames:v", "1", str(tmp / "s2.png"))
    ff("-f", "lavfi", "-i", "sine=frequency=330:duration=8", str(tmp / "vo.wav"))
    ff("-f", "lavfi", "-i", "sine=frequency=110:duration=3", str(tmp / "music.mp3"))
    ff("-f", "lavfi", "-i", "color=c=white:size=300x120", "-frames:v", "1", str(tmp / "logo.png"))


def test_full_production_pipeline(founder, store, env):
    """Approved storyboard → approved renders with registered results → FFmpeg assembly → QA → delivery."""
    from app import storage
    from app.agents import production
    tmp = env / "src"
    tmp.mkdir()
    _media(tmp)
    proj, tok = _project(store, stage="storyboard_approval", budget_approved=True)
    _approved_storyboard(store, proj["id"], SCENES)
    store.insert("studio_documents", {"project_id": proj["id"], "kind": "script", "version": 1, "status": "approved",
                                      "content": {"title": "t", "hook": "h", "call_to_action": "Order at tacos.test",
                                                  "lines": [{"start": 0, "end": 4, "voiceover": "Hungry for real tacos?",
                                                             "on_screen_text": "", "visual": ""},
                                                            {"start": 4, "end": 8, "voiceover": "Order online today.",
                                                             "on_screen_text": "", "visual": ""}]}})
    founder.put("/api/settings", json={"rates": {"higgsfield_usd_per_credit": 0.05,
                                                 "higgsfield_credits_per_video_second": 50, "higgsfield_credits_per_image": 10}})
    production.set_stage(proj["id"], "asset_creation", "test")
    plan = founder.post(f"/api/projects/{proj['id']}/renders").json()
    a = store.get("studio_approvals", plan["approval_id"])
    founder.post(f"/api/approvals/{a['id']}/decide", json={"approve": True})
    assert store.get("studio_projects", proj["id"])["stage"] == "animation"

    for r in store.list("studio_renders", {"project_id": proj["id"]}):
        src = tmp / ("s1.mp4" if r["scene_no"] == 1 else "s2.png")
        key = storage.put_file(f"projects/{proj['id']}/renders", str(src))["key"]
        production.register_render_result(r["id"], succeeded=True, actual_usd=3.25, result_key=key, result_url=None,
                                          notes="", actor="founder")
    for kind, f in (("voiceover", "vo.wav"), ("music", "music.mp3"), ("logo", "logo.png")):
        with open(tmp / f, "rb") as fh:
            r = founder.post(f"/api/projects/{proj['id']}/assets", data={"kind": kind, "permission": "licensed" if kind != "logo" else "customer_authorized",
                                                                         "license_note": "test licence #1"},
                             files={"file": (f, fh)})
            assert r.status_code == 200, r.text

    r = founder.post(f"/api/projects/{proj['id']}/assemble", json={})
    assert r.status_code == 200, r.text
    assert set(r.json()["content"]["deliverables"]) == {"16:9", "9:16"}

    # Missing manual sign-off → QA fails and sends the project back.
    res = founder.post(f"/api/projects/{proj['id']}/qa", json={"manual": {}}).json()
    assert not res["passed"]
    auto = {c["check"]: c["pass"] for c in res["checks"]}
    assert auto["16:9 duration"] and auto["9:16 resolution"] and auto["16:9 loudness"] and auto["subtitles match script"]
    assert store.get("studio_projects", proj["id"])["stage"] == "animation"

    production.set_stage(proj["id"], "quality_control", "test")
    ok = {m: True for m in production.MANUAL_CHECKS}
    res = founder.post(f"/api/projects/{proj['id']}/qa", json={"manual": ok}).json()
    assert res["passed"], res
    assert founder.get(f"/api/portal/{tok}").json()["review"]
    assert founder.post(f"/api/projects/{proj['id']}/deliver").status_code == 200

    fin = founder.get("/api/finance").json()
    m = [x for x in fin["projects"] if x["project_id"] == proj["id"]][0]
    assert m["cost"] == pytest.approx(6.5) and m["price"] == 399.0


def test_revisions_counted_and_billable(client, store):
    proj, tok = _project(store, stage="client_review", revisions_allowed=1)
    assert client.post(f"/api/portal/{tok}/revision", json={"notes": "Make the logo bigger"}).json()["billable"] is False
    store.update("studio_projects", proj["id"], {"stage": "client_review"})
    assert client.post(f"/api/portal/{tok}/revision", json={"notes": "One more change please"}).json()["billable"] is True


def test_publish_requires_customer_permission(founder, store):
    proj, tok = _project(store, stage="delivery")
    assert founder.post(f"/api/projects/{proj['id']}/publish").status_code == 400
    founder.post(f"/api/portal/{tok}/portfolio", json={"granted": True})
    assert founder.post(f"/api/projects/{proj['id']}/publish").json()["kind"] == "publish_client_work"


def test_director_disabled_by_default(founder):
    from app.agents.director import run_daily
    assert run_daily()["skipped"]
    r = founder.post("/api/workflow/run").json()
    assert any("No locations" in s for s in r["skipped"])


def test_cron_requires_secret(client):
    assert client.post("/api/cron/daily").status_code == 401
    assert client.post("/api/cron/daily", headers={"Authorization": "Bearer cron-secret"}).status_code == 200


def test_agents_show_only_recorded_activity(founder):
    d = founder.get("/api/agents").json()
    assert len(d["agents"]) == 16
    assert all(a["completed"] == 0 and a["last_success"] is None for a in d["agents"])
