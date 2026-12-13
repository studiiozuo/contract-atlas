"""Governance primitives used by every agent: audit log, founder approvals,
agent-run recording, and the cost ledger / budget enforcement.
"""
from __future__ import annotations

import contextlib
import traceback
from datetime import datetime, timezone
from typing import Any, Callable, Iterator

from .config import get_settings
from .db import get_setting, get_store, now_iso


# ─── Audit ──────────────────────────────────────────────────────────────────
def audit(actor: str, action: str, entity: str = "", entity_id: str = "", detail: dict | None = None) -> None:
    get_store().insert("studio_audit", {
        "actor": actor, "action": action, "entity": entity,
        "entity_id": entity_id, "detail": detail or {},
    })


# ─── Approvals ──────────────────────────────────────────────────────────────
APPROVAL_KINDS = {
    "paid_generation": "Paid generation (images, video, voice)",
    "external_outreach": "External outreach message",
    "new_subscription": "New subscription or credit purchase",
    "refund": "Refund",
    "discount": "Nonstandard discount",
    "publish_client_work": "Publish client work",
    "budget_overrun": "Spending above project budget",
    "production_budget": "Project production budget",
    "storyboard": "Storyboard sign-off before rendering",
    "catalog_publish": "Publish catalog changes to WooCommerce",
}

# kind -> callable(approval_row, actor) executed when the founder approves.
_on_approve: dict[str, Callable[[dict, str], Any]] = {}
_on_reject: dict[str, Callable[[dict, str], Any]] = {}


def on_approve(kind: str):
    def deco(fn):
        _on_approve[kind] = fn
        return fn
    return deco


def on_reject(kind: str):
    def deco(fn):
        _on_reject[kind] = fn
        return fn
    return deco


class ApprovalError(RuntimeError):
    pass


def request_approval(kind: str, title: str, *, entity: str, entity_id: str,
                     requested_by: str, amount_usd: float = 0.0, payload: dict | None = None) -> dict:
    if kind not in APPROVAL_KINDS:
        raise ApprovalError(f"unknown approval kind {kind}")
    store = get_store()
    # One open request per (kind, entity) — avoids duplicate queue entries.
    for a in store.list("studio_approvals", {"kind": kind, "entity_id": entity_id, "status": "pending"}):
        return a
    row = store.insert("studio_approvals", {
        "kind": kind, "title": title, "entity": entity, "entity_id": entity_id,
        "requested_by": requested_by, "amount_usd": round(float(amount_usd), 2),
        "payload": payload or {}, "status": "pending",
    })
    audit(requested_by, "approval.requested", "studio_approvals", row["id"], {"kind": kind, "title": title})
    return row


def decide(approval_id: str, approve: bool, actor: str, note: str = "") -> dict:
    store = get_store()
    a = store.get("studio_approvals", approval_id)
    if not a:
        raise ApprovalError("approval not found")
    if a["status"] != "pending":
        raise ApprovalError(f"approval already {a['status']}")
    a = store.update("studio_approvals", approval_id, {
        "status": "approved" if approve else "rejected",
        "decided_by": actor, "decided_at": now_iso(), "note": note,
    })
    audit(actor, "approval.approved" if approve else "approval.rejected", "studio_approvals", approval_id,
          {"kind": a["kind"], "note": note})
    hook = (_on_approve if approve else _on_reject).get(a["kind"])
    if hook:
        try:
            result = hook(a, actor)
            a = store.update("studio_approvals", approval_id, {"result": result if isinstance(result, dict) else {}})
        except Exception as e:  # the decision stands; the follow-up failure is recorded
            a = store.update("studio_approvals", approval_id, {"result": {"error": str(e)}})
            audit("system", "approval.hook_failed", "studio_approvals", approval_id, {"error": str(e)})
    return a


def is_approved(kind: str, entity_id: str) -> bool:
    return any(get_store().list("studio_approvals", {"kind": kind, "entity_id": entity_id, "status": "approved"}))


# ─── Agent runs ─────────────────────────────────────────────────────────────
class AgentRun:
    def __init__(self, row: dict):
        self.row = row
        self.cost_usd = 0.0
        self.output: dict = {}

    @property
    def id(self) -> str:
        return self.row["id"]

    def add_cost(self, usd: float) -> None:
        self.cost_usd += usd


@contextlib.contextmanager
def agent_run(agent: str, task: str, entity: str = "", entity_id: str = "") -> Iterator[AgentRun]:
    """Record an agent task. Only real, completed work shows up in the Agent Activity Center."""
    store = get_store()
    row = store.insert("studio_agent_runs", {
        "agent": agent, "task": task, "entity": entity, "entity_id": entity_id,
        "status": "running", "started_at": now_iso(),
    })
    run = AgentRun(row)
    try:
        yield run
    except Exception as e:
        store.update("studio_agent_runs", row["id"], {
            "status": "failed", "finished_at": now_iso(), "error": str(e)[:1000],
            "cost_usd": round(run.cost_usd, 4), "trace": traceback.format_exc()[-2000:],
        })
        raise
    else:
        store.update("studio_agent_runs", row["id"], {
            "status": "succeeded", "finished_at": now_iso(),
            "cost_usd": round(run.cost_usd, 4), "output": run.output,
        })


# ─── Ledger & budgets ───────────────────────────────────────────────────────
# Ledger kinds. Revenue is positive; everything else is stored as a positive amount and
# its sign is implied by kind.
REVENUE_KINDS = {"revenue"}
COST_KINDS = {"refund", "payment_fee", "cost_ai", "cost_generation", "cost_voice", "cost_leads",
              "cost_subscription", "cost_other"}
# Operating spend counts against the monthly bootstrap budget. Production spend on a paid
# project is customer-funded and counts against that project's budget instead.
OPERATING_KINDS = {"cost_ai", "cost_leads", "cost_subscription", "cost_other", "cost_generation", "cost_voice"}


class BudgetExceeded(RuntimeError):
    pass


def record_ledger(kind: str, amount_usd: float, *, description: str, project_id: str | None = None,
                  order_id: str | None = None, source: str = "", estimated: bool = False,
                  external_ref: str = "") -> dict:
    if kind not in REVENUE_KINDS | COST_KINDS:
        raise ValueError(f"unknown ledger kind {kind}")
    store = get_store()
    if external_ref:  # idempotency: webhooks are retried
        for existing in store.list("studio_ledger", {"external_ref": external_ref, "kind": kind}):
            return existing
    return store.insert("studio_ledger", {
        "kind": kind, "amount_usd": round(float(amount_usd), 4), "description": description,
        "project_id": project_id, "order_id": order_id, "source": source,
        "estimated": estimated, "external_ref": external_ref, "occurred_at": now_iso(),
    })


def _month_key(iso: str) -> str:
    return iso[:7]


def operating_spend_this_month() -> float:
    month = datetime.now(timezone.utc).strftime("%Y-%m")
    total = 0.0
    for e in get_store().list("studio_ledger"):
        if e["kind"] in OPERATING_KINDS and not e.get("project_id") and _month_key(e.get("occurred_at", "")) == month:
            total += float(e["amount_usd"])
    return round(total, 4)


def operating_budget() -> float:
    return float(get_setting("monthly_operating_budget_usd", get_settings().monthly_operating_budget_usd))


def check_operating_budget(amount_usd: float, what: str) -> None:
    spent = operating_spend_this_month()
    budget = operating_budget()
    if spent + amount_usd > budget:
        raise BudgetExceeded(
            f"{what} needs ${amount_usd:.2f} but only ${max(budget - spent, 0):.2f} of the "
            f"${budget:.2f} monthly operating budget remains. Raise the budget in Settings to continue."
        )


def project_spend(project_id: str) -> float:
    return round(sum(float(e["amount_usd"]) for e in get_store().list("studio_ledger", {"project_id": project_id})
                     if e["kind"] in {"cost_ai", "cost_generation", "cost_voice", "cost_other"}), 4)


def check_project_budget(project: dict, amount_usd: float, what: str) -> None:
    budget = float(project.get("production_budget_usd") or 0)
    spent = project_spend(project["id"])
    if not project.get("budget_approved"):
        raise BudgetExceeded("The project's production budget has not been approved yet.")
    if spent + amount_usd > budget:
        # An approved budget_overrun raises production_budget_usd, so this check stays simple.
        raise BudgetExceeded(
            f"{what} (${amount_usd:.2f}) would take project spend to ${spent + amount_usd:.2f}, over its "
            f"${budget:.2f} budget. Request a budget-overrun approval first."
        )
