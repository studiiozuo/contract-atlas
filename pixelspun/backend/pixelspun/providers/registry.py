"""Provider registry, health cache and the zero-cost generation router."""
from __future__ import annotations

import hashlib
import json
import shutil
import time
from pathlib import Path

from .. import config, db
from .base import ImageRequest, PaymentRequired, ProviderInfo, ProviderUnavailable
from .comfyui import ComfyUI
from .huggingface import HuggingFace
from .local_diffusers import LocalDiffusers
from .pollinations import Pollinations
from .procedural import Procedural

ADAPTERS = {p.info.id: p for p in (ComfyUI(), Pollinations(), LocalDiffusers(), HuggingFace(), Procedural())}

# Providers that exist in the user's stack but cannot be driven by the Python worker
# (MCP-only, GPU-only or paid). Shown on the AI Resources tab with their real status.
CATALOG_ONLY = [
    ProviderInfo("comfyui_video", "Wan 2.x / LTX-Video / AnimateDiff via ComfyUI", "video",
                 "Wan2.1/2.2 I2V (Apache-2.0), LTX-Video (LTXV open weights license), AnimateDiff",
                 "Apache-2.0 (Wan); LTX-Video license allows commercial use under revenue threshold — verify",
                 "NVIDIA GPU 12–24 GB VRAM; ~1–6 min per 4 s clip", priority=1, enabled_default=False),
    ProviderInfo("colab_kaggle", "Google Colab / Kaggle notebooks", "video",
                 "Run the ComfyUI worker in a notebook, expose via tunnel, set PIXELSPUN_COMFYUI_URL",
                 "Colab/Kaggle ToS — interactive use only; no unattended mining of free tiers",
                 "Free T4/P100 GPUs with session limits (Kaggle ~30 GPU h/week)", priority=2,
                 enabled_default=False, callable_from_worker=False),
    ProviderInfo("higgsfield", "Higgsfield (MCP)", "video", "Higgsfield video/image models via MCP",
                 "Higgsfield terms", "Hosted", cost_per_request_usd=0.0, priority=30,
                 enabled_default=False, callable_from_worker=False),
    ProviderInfo("vidiq", "vidIQ generation (MCP)", "video", "MiniMax H3, Veo 3.1, Seedance, Wan via vidIQ MCP",
                 "vidIQ terms", "Hosted", priority=31, enabled_default=False, callable_from_worker=False),
    ProviderInfo("openart", "OpenArt", "image", "Not connected in this MCP stack", "OpenArt terms", "Hosted",
                 priority=40, enabled_default=False, callable_from_worker=False),
    ProviderInfo("magnific", "Magnific", "image", "Not connected in this MCP stack (upscaler, paid)", "Magnific terms",
                 "Hosted", priority=41, enabled_default=False, callable_from_worker=False),
]

# Status observed from the MCP inspection at build time. Refresh with POST /api/providers/{id}/status.
MCP_OBSERVED = {
    "higgsfield": ("not_eligible", "MCP balance: 0.25 credits, 0 free generations — generation would need a credit purchase"),
    "vidiq": ("requires_approval", "MCP balance: 150 renewable plan credits; video generation spends plan credits — enable only with explicit approval"),
    "openart": ("not_connected", "No OpenArt MCP server or API key in this stack"),
    "magnific": ("not_connected", "No Magnific MCP server or API key in this stack"),
    "colab_kaggle": ("manual", "Requires you to start a notebook session; see docs/DEPLOYMENT.md"),
    "comfyui_video": ("unavailable", "No GPU worker attached (this container is CPU-only)"),
}

HEALTH_TTL = 120


def seed_providers() -> None:
    infos = [a.info for a in ADAPTERS.values()] + CATALOG_ONLY
    with db.tx() as c:
        for i in infos:
            c.execute(
                """INSERT INTO generation_providers(id,name,kind,enabled,priority,models,cost_per_request_usd,daily_limit,license,hardware,callable_from_worker)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(id) DO UPDATE SET name=excluded.name, kind=excluded.kind, models=excluded.models,
                     cost_per_request_usd=excluded.cost_per_request_usd, daily_limit=excluded.daily_limit,
                     license=excluded.license, hardware=excluded.hardware, callable_from_worker=excluded.callable_from_worker""",
                (i.id, i.name, i.kind, int(i.enabled_default), i.priority, i.models, i.cost_per_request_usd,
                 i.daily_limit, i.license, i.hardware, int(i.callable_from_worker)))
            if i.id in MCP_OBSERVED:
                st, detail = MCP_OBSERVED[i.id]
                c.execute("UPDATE generation_providers SET status=?, status_detail=?, checked_at=datetime('now') WHERE id=? AND status='unknown'",
                          (st, detail, i.id))


def refresh_health(provider_id: str, force: bool = False) -> dict:
    row = db.q1("SELECT * FROM generation_providers WHERE id=?", (provider_id,))
    adapter = ADAPTERS.get(provider_id)
    if not row or not adapter:
        return row or {}
    fresh = row["checked_at"] and db.q1(
        "SELECT (julianday('now')-julianday(?))*86400 < ? AS ok", (row["checked_at"], HEALTH_TTL))["ok"]
    cooldown = db.get_setting(f"cooldown:{provider_id}", 0)
    if cooldown and cooldown > time.time():
        if row["status"] != "rate_limited":
            db.ex("UPDATE generation_providers SET status='rate_limited' WHERE id=?", (provider_id,))
            row = db.q1("SELECT * FROM generation_providers WHERE id=?", (provider_id,))
        return row
    if fresh and not force and row["status"] not in ("unknown", "rate_limited"):
        return row
    if config.OFFLINE and provider_id != "procedural":
        status, detail = "unavailable", "Offline mode (PIXELSPUN_OFFLINE=1)"
    else:
        status, detail = adapter.health()
    db.ex("UPDATE generation_providers SET status=?, status_detail=?, checked_at=datetime('now') WHERE id=?",
          (status, detail, provider_id))
    return db.q1("SELECT * FROM generation_providers WHERE id=?", (provider_id,))


def provider_overview() -> list[dict]:
    rows = db.q("SELECT * FROM generation_providers ORDER BY priority")
    for r in rows:
        r["used_today"] = db.q1("SELECT COUNT(*) n FROM generation_jobs WHERE provider_id=? AND status='done' AND date(created_at)=date('now')", (r["id"],))["n"]
        r["active_jobs"] = db.q1("SELECT COUNT(*) n FROM generation_jobs WHERE provider_id=? AND status='running'", (r["id"],))["n"]
        r["spent_usd"] = db.q1("SELECT COALESCE(SUM(cost_usd),0) s FROM generation_jobs WHERE provider_id=?", (r["id"],))["s"]
        r["quota_remaining"] = (r["daily_limit"] - r["used_today"]) if r["daily_limit"] else None
    return rows


def zero_cost_gate(provider_id: str, project: dict, req: ImageRequest) -> tuple[bool, dict]:
    """Section 09: validate availability, payment, limits and permissions BEFORE submitting."""
    row = refresh_health(provider_id)
    adapter = ADAPTERS[provider_id]
    used = db.q1("SELECT COUNT(*) n FROM generation_jobs WHERE provider_id=? AND status IN ('done','running') AND date(created_at)=date('now')",
                 (provider_id,))["n"]
    cost = adapter.info.cost_per_request_usd
    remaining_budget = float(project["max_spend_usd"]) - float(project["spent_usd"])
    checks = {
        "emergency_stop_off": not db.get_setting("emergency_stop", False),
        "enabled": bool(row["enabled"]),
        "available": row["status"] == "available",
        "no_payment_required": (not adapter.requires_payment(req)) or cost <= remaining_budget,
        "within_budget": cost <= max(remaining_budget, 0.0),
        "within_daily_limit": row["daily_limit"] is None or used < row["daily_limit"],
        "license_ok": not (project.get("_commercial") and "NON-commercial" in (row["license"] or "")),
    }
    report = {"provider": provider_id, "checks": checks, "cost_usd": cost, "status_detail": row["status_detail"]}
    return all(checks.values()), report


def cache_key(prompt: str, negative: str, seed: int, w: int, h: int) -> str:
    return hashlib.sha256(json.dumps([prompt, negative, seed, w, h]).encode()).hexdigest()[:32]


def generate_image(project: dict, req: ImageRequest, scene_id: int | None = None, kind: str = "scene_image",
                   prefer: str | None = None) -> dict:
    """Route an image request through eligible free providers. Returns the visual_assets row."""
    key = cache_key(req.prompt, req.negative, req.seed, req.width, req.height)
    cached = db.q1("SELECT * FROM visual_assets WHERE cache_key=? AND native_ai=1 ORDER BY id DESC LIMIT 1", (key,))
    if cached and Path(config.DATA_DIR / cached["path"]).exists():
        if cached["project_id"] != project["id"] or kind != cached["kind"]:
            dst = req.out_path
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(config.DATA_DIR / cached["path"], dst)
            aid = db.ex("""INSERT INTO visual_assets(project_id,kind,path,provider,model,native_ai,prompt,seed,cache_key,width,height)
                           VALUES(?,?,?,?,?,?,?,?,?,?,?)""", (project["id"], kind, str(dst.relative_to(config.DATA_DIR)),
                                                           cached["provider"], cached["model"], 1, req.prompt, req.seed, key,
                                                           cached["width"], cached["height"]))
            return db.q1("SELECT * FROM visual_assets WHERE id=?", (aid,))
        return cached

    order = [r["id"] for r in db.q("SELECT id FROM generation_providers WHERE callable_from_worker=1 AND kind IN ('image','procedural') ORDER BY priority")
             if r["id"] in ADAPTERS]
    if prefer and prefer in order:
        order.remove(prefer)
        order.insert(0, prefer)
    attempts = []
    for pid in order:
        if db.get_setting("emergency_stop", False) and pid != "procedural":
            attempts.append({"provider": pid, "skipped": "emergency stop"})
            continue
        ok, report = zero_cost_gate(pid, project, req)
        if not ok:
            db.ex("INSERT INTO generation_jobs(project_id,scene_id,provider_id,kind,prompt,status,gate_report) VALUES(?,?,?,?,?,?,?)",
                  (project["id"], scene_id, pid, kind, req.prompt[:4000], "refused", json.dumps(report)))
            attempts.append(report)
            continue
        adapter = ADAPTERS[pid]
        jid = db.ex("INSERT INTO generation_jobs(project_id,scene_id,provider_id,kind,prompt,status,gate_report,cost_usd) VALUES(?,?,?,?,?,?,?,?)",
                    (project["id"], scene_id, pid, kind, req.prompt[:4000], "running", json.dumps(report), 0.0))
        db.emit(project["id"], "generation", scene_id=scene_id, provider=pid, status="running")
        t0 = time.time()
        for attempt in range(5):
            try:
                meta = adapter.generate_image(req)
                cost = adapter.info.cost_per_request_usd
                db.ex("UPDATE generation_jobs SET status='done', duration_s=?, cost_usd=? WHERE id=?", (time.time() - t0, cost, jid))
                if cost:
                    db.ex("UPDATE video_projects SET spent_usd=spent_usd+? WHERE id=?", (cost, project["id"]))
                aid = db.ex("""INSERT INTO visual_assets(project_id,kind,path,provider,model,native_ai,prompt,seed,cache_key,width,height)
                               VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                            (project["id"], kind, str(req.out_path.relative_to(config.DATA_DIR)), pid, meta.get("model"),
                             int(adapter.info.native_ai), req.prompt, req.seed, key if adapter.info.native_ai else None,
                             meta.get("width"), meta.get("height")))
                return db.q1("SELECT * FROM visual_assets WHERE id=?", (aid,))
            except PaymentRequired as e:
                db.ex("UPDATE generation_jobs SET status='failed', error=? WHERE id=?", (f"payment required: {e}", jid))
                db.ex("UPDATE generation_providers SET status='not_eligible', status_detail=?, checked_at=datetime('now') WHERE id=?", (str(e), pid))
                attempts.append({"provider": pid, "error": str(e)})
                break
            except ProviderUnavailable as e:
                ra = getattr(e, "retry_after", None)
                if ra is not None:
                    # free-tier rate limit: cool the provider down and fall through to the next free provider
                    cool = max(ra, 45) * 2
                    db.set_setting(f"cooldown:{pid}", time.time() + cool)
                    db.ex("UPDATE generation_providers SET status='rate_limited', status_detail=?, checked_at=datetime('now') WHERE id=?",
                          (f"{e} — cooling down {cool:.0f}s", pid))
                    db.emit(project["id"], "generation", scene_id=scene_id, provider=pid, status="waiting_free_quota", retry_in=cool)
                if attempt >= 2 or ra is not None:
                    db.ex("UPDATE generation_jobs SET status='failed', error=?, duration_s=? WHERE id=?", (str(e), time.time() - t0, jid))
                    attempts.append({"provider": pid, "error": str(e)})
                else:
                    time.sleep(8 * (attempt + 1))
                    continue
                break
            except Exception as e:  # noqa: BLE001
                db.ex("UPDATE generation_jobs SET status='failed', error=? WHERE id=?", (repr(e)[:2000], jid))
                attempts.append({"provider": pid, "error": repr(e)})
                break
    raise ProviderUnavailable(f"No eligible free provider could serve the request: {json.dumps(attempts)[:1500]}")
