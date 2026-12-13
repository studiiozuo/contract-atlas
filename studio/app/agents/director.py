"""Agent 01 — Studio Director: the configurable daily sales workflow.

Steps (all limits editable in Settings → Daily workflow):
 1. Discover up to `discover_limit` businesses across the configured industries × locations.
 2. Score every unscored prospect from its public website.
 3. Select the top `select_top` qualified prospects that have no concepts yet.
 4. Generate personalised concepts for them.
 5. Draft outreach for those with a public email → queued for founder approval (never sent here).
Responses, proposals, checkout, onboarding and production follow from founder actions,
customer actions and payment webhooks.

Targets are operating goals, not promises. The run stops cleanly when the operating budget
is exhausted and reports what it skipped.
"""
from __future__ import annotations

from ..core import BudgetExceeded, agent_run
from ..db import get_setting, get_store, put_setting
from ..integrations import claude, places
from . import leads, outreach

DEFAULT_WORKFLOW = {
    "enabled": False,               # off until the founder configures industries and locations
    "industries": ["restaurant", "roofing", "hvac"],
    "locations": [],                # e.g. ["Austin, TX"] — required
    "discover_limit": 100,
    "select_top": 20,
    "use_places": True,
    "use_research": False,          # Claude web research costs more per lead than Places
    "draft_outreach": True,
}


def config() -> dict:
    return {**DEFAULT_WORKFLOW, **(get_setting("daily_workflow", {}) or {})}


def save_config(cfg: dict) -> dict:
    merged = {**config(), **{k: v for k, v in cfg.items() if k in DEFAULT_WORKFLOW}}
    merged["discover_limit"] = max(0, min(500, int(merged["discover_limit"])))
    merged["select_top"] = max(0, min(100, int(merged["select_top"])))
    put_setting("daily_workflow", merged)
    return merged


def run_daily(actor: str = "director", force: bool = False) -> dict:
    cfg = config()
    report: dict = {"discovered": 0, "scored": 0, "concepts": 0, "drafts": 0, "skipped": [], "errors": []}
    if not cfg["enabled"] and not force:
        report["skipped"].append("Daily workflow is disabled in Settings.")
        return report
    store = get_store()
    with agent_run("director", "Daily sales workflow") as run:
        # 1. Discover
        pairs = [(i, l) for l in cfg["locations"] for i in cfg["industries"]]
        if not pairs:
            report["skipped"].append("No locations configured — discovery skipped.")
        per_pair = max(1, cfg["discover_limit"] // max(1, len(pairs))) if pairs else 0
        for ind, loc in pairs:
            if report["discovered"] >= cfg["discover_limit"]:
                break
            limit = min(per_pair, cfg["discover_limit"] - report["discovered"])
            try:
                if cfg["use_places"] and places.available():
                    report["discovered"] += leads.discover_places(ind, loc, limit, actor)["created"]
                elif cfg["use_research"] and claude.available():
                    report["discovered"] += leads.discover_research(ind, loc, limit, actor)["created"]
                else:
                    report["skipped"].append("No discovery source configured (Places key or Claude research).")
                    break
            except BudgetExceeded as e:
                report["skipped"].append(str(e))
                break
            except Exception as e:
                report["errors"].append(f"discover {ind}/{loc}: {e}")

        # 2. Score
        for p in store.list("studio_prospects", {"stage": "discovered"}):
            if p.get("score") is not None:
                continue
            try:
                leads.enrich_and_score(p["id"], actor)
                report["scored"] += 1
            except Exception as e:
                report["errors"].append(f"score {p.get('business_name')}: {e}")

        # 3–4. Select & concept
        candidates = [p for p in store.list("studio_prospects", {"qualified": True}, order="score")
                      if p["stage"] == "qualified" and not p.get("unsubscribed")]
        for p in candidates[: cfg["select_top"]]:
            try:
                leads.create_concepts(p["id"], actor)
                report["concepts"] += 1
            except BudgetExceeded as e:
                report["skipped"].append(str(e))
                break
            except Exception as e:
                report["errors"].append(f"concepts {p.get('business_name')}: {e}")

        # 5. Outreach drafts → founder approval queue
        if cfg["draft_outreach"]:
            for p in store.list("studio_prospects", {"stage": "concept_created"}, order="score"):
                if report["drafts"] >= cfg["select_top"]:
                    break
                if not p.get("email") or store.list("studio_outreach", {"prospect_id": p["id"]}):
                    continue
                try:
                    outreach.draft_outreach(p["id"], actor=actor)
                    report["drafts"] += 1
                except outreach.OutreachBlocked as e:
                    report["skipped"].append(f"{p.get('business_name')}: {e}")
                except BudgetExceeded as e:
                    report["skipped"].append(str(e))
                    break
                except Exception as e:
                    report["errors"].append(f"draft {p.get('business_name')}: {e}")
        run.output = report
    return report
