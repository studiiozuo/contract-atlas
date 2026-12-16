import json

import pytest

from conftest import THEME
from zuo_services.workflow import TASKS, build, critical_path_minutes, validate_dag


@pytest.fixture(scope="module")
def data():
    return build(json.loads((THEME / "data" / "seed.json").read_text()))


def test_network_matches_seed_agents(data):
    seed = json.loads((THEME / "data" / "seed.json").read_text())
    agents = {i["slug"] for i in seed["items"] if i["type"] == "zuo_agent"}
    nodes = {n["id"]: n for n in data["network"]["nodes"]}
    assert agents <= nodes.keys()
    for e in data["network"]["edges"]:
        assert e["from"] in nodes and e["to"] in nodes
    # PixelSpun demo agents must stay labelled as simulated
    assert nodes["lead-scout"]["reality"] == "simulated"
    assert nodes["atlas-commander"]["reality"] == "working"
    assert any(n["kind"] == "human" for n in nodes.values()), "people stay in the loop"


def test_simulation_is_labelled_sample(data):
    sim = data["simulation"]
    assert sim["sample"] is True
    assert sum(1 for t in sim["tasks"] if t["qaGate"]) == 1
    assert all(t["agent"] for t in sim["tasks"])


def test_checked_in_file_is_current(data):
    on_disk = json.loads((THEME / "data" / "workflows.json").read_text())
    assert on_disk == data, "run: python -m zuo_services.workflow --seed ... --out ..."


def test_dag_validation():
    validate_dag(TASKS)
    assert critical_path_minutes(TASKS) > 0
    with pytest.raises(ValueError, match="cycle"):
        validate_dag([{"id": "a", "depends": ["b"]}, {"id": "b", "depends": ["a"]}])
    with pytest.raises(ValueError, match="unknown"):
        validate_dag([{"id": "a", "depends": ["zzz"]}])
