"""Generate ``data/workflows.json`` for the Engineering Lab and Command Center.

* ``network`` is derived from the agent records in ``data/seed.json`` (or a
  WordPress export with the same shape): nodes keep each agent's category and
  reality label, edges come from ``connects_to``. Shared services and the human
  review step are added so the diagram shows where people stay in the loop.
* ``simulation`` is a sample production DAG for one AI-animated episode. It is
  clearly sample data: durations and costs are illustrative defaults that the
  founder should replace with measured numbers.

    python -m zuo_services.workflow --seed ../theme/zuo-universe/data/seed.json \
        --out ../theme/zuo-universe/data/workflows.json
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

SCHEMA_VERSION = 1

# Shared infrastructure each system's agents talk to. Names are generic on purpose:
# no hostnames, keys or vendor account details are ever written to the public file.
SERVICES: dict[str, list[dict[str, str]]] = {
    "Contract Atlas": [
        {"id": "svc-queue", "label": "Job queue", "kind": "service"},
        {"id": "svc-db", "label": "Records database", "kind": "service"},
        {"id": "svc-llm", "label": "LLM structured output", "kind": "service"},
        {"id": "human-review", "label": "Founder review", "kind": "human"},
    ],
    "PixelSpun Workforce": [
        {"id": "svc-builder", "label": "Site template library", "kind": "service"},
        {"id": "human-client", "label": "Client approval", "kind": "human"},
    ],
}

SERVICE_LINKS: dict[str, list[tuple[str, str]]] = {
    "Contract Atlas": [("atlas-commander", "svc-queue"), ("svc-queue", "svc-db"), ("document-intel", "svc-llm"),
                       ("proposal-architect", "svc-llm"), ("proposal-architect", "human-review"),
                       ("atlas-commander", "human-review")],
    "PixelSpun Workforce": [("site-builder", "svc-builder"), ("qa-reviewer", "human-client"),
                            ("human-client", "deploy-agent")],
}

# One AI-animated episode (≈90 s finished runtime). Illustrative sample values.
STAGES = [
    {"id": "script", "label": "Script", "agent": "Writer agent"},
    {"id": "board", "label": "Storyboard", "agent": "Board agent"},
    {"id": "design", "label": "Design", "agent": "Design agent"},
    {"id": "voice", "label": "Voice", "agent": "Voice agent"},
    {"id": "frames", "label": "Key frames", "agent": "Image agent"},
    {"id": "motion", "label": "Animation", "agent": "Motion agent"},
    {"id": "edit", "label": "Edit", "agent": "Editor agent"},
    {"id": "qa", "label": "QA review", "agent": "QA agent", "qa": True},
    {"id": "publish", "label": "Publish", "agent": "Release agent"},
]

TASKS: list[dict[str, Any]] = [
    {"id": "t-script", "stage": "script", "label": "Draft episode script", "minutes": 6, "cost": 0.40, "depends": []},
    {"id": "t-beat", "stage": "script", "label": "Punch-up and beat sheet", "minutes": 3, "cost": 0.20, "depends": ["t-script"]},
    {"id": "t-board", "stage": "board", "label": "Shot list and storyboard", "minutes": 5, "cost": 0.60, "depends": ["t-beat"]},
    {"id": "t-chars", "stage": "design", "label": "Character reference sheets", "minutes": 6, "cost": 1.80, "depends": ["t-beat"]},
    {"id": "t-sets", "stage": "design", "label": "Set and prop references", "minutes": 4, "cost": 1.20, "depends": ["t-board"]},
    {"id": "t-voice", "stage": "voice", "label": "Voice performance takes", "minutes": 5, "cost": 2.50, "depends": ["t-beat"]},
    {"id": "t-frames-a", "stage": "frames", "label": "Generate key frames, act 1", "minutes": 7, "cost": 3.00, "depends": ["t-chars", "t-sets", "t-board"]},
    {"id": "t-frames-b", "stage": "frames", "label": "Generate key frames, act 2", "minutes": 7, "cost": 3.00, "depends": ["t-chars", "t-sets", "t-board"]},
    {"id": "t-motion-a", "stage": "motion", "label": "Animate shots, act 1", "minutes": 9, "cost": 14.00, "depends": ["t-frames-a"]},
    {"id": "t-motion-b", "stage": "motion", "label": "Animate shots, act 2", "minutes": 9, "cost": 14.00, "depends": ["t-frames-b"]},
    {"id": "t-lipsync", "stage": "voice", "label": "Lip-sync pass", "minutes": 4, "cost": 3.00, "depends": ["t-voice", "t-motion-a", "t-motion-b"]},
    {"id": "t-edit", "stage": "edit", "label": "Assemble cut, music and sound", "minutes": 8, "cost": 0.50, "depends": ["t-lipsync"]},
    {"id": "t-qa", "stage": "qa", "label": "Continuity and quality gate", "minutes": 3, "cost": 0.30, "depends": ["t-edit"], "qaGate": True},
    {"id": "t-publish", "stage": "publish", "label": "Captions, thumbnail and release", "minutes": 3, "cost": 0.20, "depends": ["t-qa"]},
]


def _agents(seed: dict[str, Any]) -> list[dict[str, Any]]:
    return [i for i in seed.get("items", []) if i.get("type") == "zuo_agent"]


def _system_key(system: str) -> str:
    """Map a free-text system name ("PixelSpun Workforce — demonstration model") to a SERVICES key."""
    return next((k for k in SERVICES if system.lower().startswith(k.lower())), system)


def build_network(seed: dict[str, Any]) -> dict[str, Any]:
    agents = _agents(seed)
    ids = {a["slug"] for a in agents}
    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, str]] = []
    systems: list[str] = []
    for a in agents:
        f = a.get("fields", {})
        system = _system_key(f.get("system", ""))
        if system and system not in systems:
            systems.append(system)
        nodes.append({
            "id": a["slug"], "label": a["title"], "kind": "agent",
            "category": f.get("category", "orchestration"), "reality": f.get("reality", "simulated"),
            "system": system,
        })
        for target in (t.strip() for t in str(f.get("connects_to", "")).split(",")):
            if target and target in ids and target != a["slug"]:
                edges.append({"from": a["slug"], "to": target})
    for system in systems:
        for svc in SERVICES.get(system, []):
            nodes.append({**svc, "system": system})
        for src, dst in SERVICE_LINKS.get(system, []):
            if src in ids or src.startswith(("svc-", "human-")):
                edges.append({"from": src, "to": dst})
    # de-duplicate undirected pairs
    seen: set[tuple[str, str]] = set()
    unique = []
    for e in edges:
        key = tuple(sorted((e["from"], e["to"])))
        if key not in seen:
            seen.add(key)
            unique.append(e)
    node_ids = {n["id"] for n in nodes}
    unique = [e for e in unique if e["from"] in node_ids and e["to"] in node_ids]
    return {"nodes": nodes, "edges": unique}


def build_simulation() -> dict[str, Any]:
    stage_agent = {s["id"]: s["agent"] for s in STAGES}
    tasks = [{**t, "agent": stage_agent[t["stage"]], "qaGate": bool(t.get("qaGate", False))} for t in TASKS]
    validate_dag(tasks)
    return {"sample": True, "note": "Illustrative sample values, not measured production data.",
            "stages": STAGES, "tasks": tasks}


def validate_dag(tasks: list[dict[str, Any]]) -> None:
    """Raise ValueError on unknown dependencies or cycles."""
    ids = {t["id"] for t in tasks}
    for t in tasks:
        missing = [d for d in t["depends"] if d not in ids]
        if missing:
            raise ValueError(f"{t['id']} depends on unknown task(s): {missing}")
    state: dict[str, int] = {}
    deps = {t["id"]: t["depends"] for t in tasks}

    def visit(n: str, path: tuple[str, ...]) -> None:
        if state.get(n) == 2:
            return
        if state.get(n) == 1:
            raise ValueError("cycle: " + " -> ".join((*path, n)))
        state[n] = 1
        for d in deps[n]:
            visit(d, (*path, n))
        state[n] = 2

    for n in deps:
        visit(n, ())


def critical_path_minutes(tasks: list[dict[str, Any]]) -> int:
    """Longest dependency chain, ignoring agent concurrency limits."""
    by_id = {t["id"]: t for t in tasks}
    memo: dict[str, int] = {}

    def finish(n: str) -> int:
        if n not in memo:
            t = by_id[n]
            memo[n] = t["minutes"] + max((finish(d) for d in t["depends"]), default=0)
        return memo[n]

    return max(finish(n) for n in by_id)


def build(seed: dict[str, Any]) -> dict[str, Any]:
    return {"version": SCHEMA_VERSION, "network": build_network(seed), "simulation": build_simulation()}


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--seed", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    data = build(json.loads(a.seed.read_text(encoding="utf-8")))
    a.out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    net, sim = data["network"], data["simulation"]
    print(f"wrote {a.out}: {len(net['nodes'])} nodes, {len(net['edges'])} edges, "
          f"{len(sim['tasks'])} tasks, critical path {critical_path_minutes(sim['tasks'])} min")


if __name__ == "__main__":
    main()
