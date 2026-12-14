"""Two custom MCP servers (MCP Python SDK 2.x `MCPServer`, stdio transport) over the shared tool layer.

  python -m ipradar.mcp_servers research     # public-domain research server
  python -m ipradar.mcp_servers production   # animation production server

Each tool's input schema is generated from the same Pydantic model the REST API validates against,
calls go through `services.call_tool` (gates + persistent tool_call_logs), and results are structured.
"""
from __future__ import annotations

import inspect
import sys
from typing import Any

from mcp.server.mcpserver import MCPServer
from pydantic_core import PydanticUndefined

from . import services as sv
from .db import init_db, session_scope

RESEARCH_TOOLS = ["discover_public_domain_stories", "fetch_original_source", "verify_publication_date", "research_copyright_status",
                  "check_translation_rights", "research_trademark_conflicts", "analyze_audience_demand", "calculate_ip_score",
                  "rank_franchise_opportunities", "submit_for_approval"]
PRODUCTION_TOOLS = ["generate_franchise_bible", "generate_character_bible", "generate_season_outline", "generate_episode_script",
                    "generate_animation_prompt", "calculate_production_budget", "generate_merchandise_concepts", "submit_for_approval",
                    "update_production_status", "export_franchise_package"]

INSTRUCTIONS = {
    "research": "Public Domain IP Radar — research tools. Copyright results are automated research, not legal opinions. "
                "Scores never override copyright status. Humans make every approval decision.",
    "production": "Public Domain IP Radar — animation production tools. Every generation tool refuses stories that are not "
                  "copyright-GREEN and human-approved. No tool publishes content or starts paid video generation.",
}


def _make(name: str):
    spec = sv.TOOLS[name]
    model = spec["input"]

    def fn(**kwargs: Any) -> dict:
        args = {k: v for k, v in kwargs.items() if v is not None}
        with session_scope() as s:
            if name == "update_production_status":
                args["actor"] = "agent"   # MCP clients are agents; human-only transitions stay in the dashboard
            return sv.call_tool(s, name, args, caller="mcp")

    params, ann = [], {}
    for fname, f in model.model_fields.items():
        default = inspect.Parameter.empty if f.is_required() else (None if f.default is PydanticUndefined else f.default)
        if f.default_factory is not None:
            default = None
        params.append(inspect.Parameter(fname, inspect.Parameter.KEYWORD_ONLY, default=default, annotation=f.annotation))
        ann[fname] = f.annotation
    ann["return"] = dict
    fn.__signature__ = inspect.Signature(params, return_annotation=dict)
    fn.__annotations__ = ann
    fn.__name__ = name
    fn.__doc__ = spec["description"]
    return fn


def build(kind: str) -> MCPServer:
    names = RESEARCH_TOOLS if kind == "research" else PRODUCTION_TOOLS
    server = MCPServer(name=f"ip-radar-{kind}", instructions=INSTRUCTIONS[kind], version="0.1.0")
    for n in names:
        server.add_tool(_make(n), name=n, description=sv.TOOLS[n]["description"])
    return server


if __name__ == "__main__":
    kind = sys.argv[1] if len(sys.argv) > 1 else "research"
    if kind not in ("research", "production"):
        sys.exit("usage: python -m ipradar.mcp_servers [research|production]")
    init_db()
    build(kind).run("stdio")
