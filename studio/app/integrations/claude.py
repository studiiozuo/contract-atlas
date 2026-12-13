"""Claude API access for the AI agents.

Every call: (1) checks the monthly operating budget before spending, (2) records the
actual cost from `usage` in the ledger, and (3) is attributed to the agent run.
"""
from __future__ import annotations

import json
import re
from typing import TypeVar

from pydantic import BaseModel

from ..config import get_settings
from ..core import AgentRun, check_operating_budget, record_ledger

T = TypeVar("T", bound=BaseModel)

# USD per million tokens (input, output). Keep in step with anthropic.com/pricing.
PRICES = {
    "claude-opus-5-5": (4.0, 20.0),
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-fable-5-2": (8.0, 40.0),
}
WEB_SEARCH_USD_PER_REQUEST = 0.01  # $10 per 1,000 searches
FALLBACK_BETA = "server-side-fallback-2026-07-01"


class ClaudeUnavailable(RuntimeError):
    pass


class ClaudeRefused(RuntimeError):
    pass


def available() -> bool:
    return bool(get_settings().anthropic_api_key)


def _client():
    if not available():
        raise ClaudeUnavailable("ANTHROPIC_API_KEY is not configured.")
    import anthropic
    s = get_settings()
    return anthropic.Anthropic(api_key=s.anthropic_api_key, max_retries=s.max_retries, timeout=300)


def _price(model: str) -> tuple[float, float]:
    return PRICES.get(model, PRICES["claude-opus-5-5"])


def estimate_cost(prompt_chars: int, max_output_tokens: int, model: str | None = None) -> float:
    pin, pout = _price(model or get_settings().anthropic_model)
    # Expect roughly a quarter of the output cap on average; the check is a guard, not a quote.
    return (prompt_chars / 4 * pin + max_output_tokens / 4 * pout) / 1_000_000


def usage_cost(usage, model: str) -> float:
    pin, pout = _price(model)
    cache_read = getattr(usage, "cache_read_input_tokens", 0) or 0
    cache_write = getattr(usage, "cache_creation_input_tokens", 0) or 0
    cost = (usage.input_tokens * pin + cache_write * pin * 1.25 + cache_read * pin * 0.1
            + usage.output_tokens * pout) / 1_000_000
    stu = getattr(usage, "server_tool_use", None)
    if stu is not None:
        cost += (getattr(stu, "web_search_requests", 0) or 0) * WEB_SEARCH_USD_PER_REQUEST
    return cost


def _charge(run: AgentRun | None, usage, model: str, what: str, project_id: str | None) -> None:
    cost = usage_cost(usage, model)
    if run:
        run.add_cost(cost)
    record_ledger("cost_ai", cost, description=f"Claude: {what}", project_id=project_id, source=model)


def _check_refusal(resp) -> None:
    if resp.stop_reason == "refusal":
        details = getattr(resp, "stop_details", None)
        raise ClaudeRefused(f"Claude declined this request ({getattr(details, 'category', None) or 'unspecified'}).")


def structured(schema: type[T], *, system: str, prompt: str, what: str, run: AgentRun | None = None,
               project_id: str | None = None, max_tokens: int = 8000, effort: str = "medium") -> T:
    """Single call returning a validated Pydantic object."""
    s = get_settings()
    model = s.anthropic_model
    check_operating_budget(estimate_cost(len(system) + len(prompt), max_tokens, model), f"Claude: {what}")
    resp = _client().beta.messages.parse(
        model=model, max_tokens=max_tokens, system=system,
        messages=[{"role": "user", "content": prompt}],
        output_format=schema, output_config={"effort": effort},
        betas=[FALLBACK_BETA], fallbacks="default",
    )
    _charge(run, resp.usage, model, what, project_id)
    _check_refusal(resp)
    if resp.parsed_output is None:
        raise RuntimeError(f"Claude returned no structured output for {what} (stop: {resp.stop_reason}).")
    return resp.parsed_output


def research_json(*, system: str, prompt: str, what: str, run: AgentRun | None = None,
                  max_searches: int = 5, max_tokens: int = 16000) -> tuple[object, list[str]]:
    """Web-search-grounded research. Returns (parsed JSON from the final text, URLs actually
    returned by the search tool). Callers must keep only records whose source URL is in that list."""
    s = get_settings()
    model = s.anthropic_model
    check_operating_budget(estimate_cost(len(system) + len(prompt), max_tokens, model)
                           + max_searches * WEB_SEARCH_USD_PER_REQUEST, f"Claude research: {what}")
    client = _client()
    messages: list = [{"role": "user", "content": prompt}]
    tools = [{"type": "web_search_20260318", "name": "web_search", "max_uses": max_searches}]
    seen_urls: list[str] = []
    text = ""
    for _ in range(4):  # resume pause_turn a bounded number of times
        resp = client.beta.messages.create(
            model=model, max_tokens=max_tokens, system=system, messages=messages, tools=tools,
            output_config={"effort": "medium"}, betas=[FALLBACK_BETA], fallbacks="default",
        )
        _charge(run, resp.usage, model, what, None)
        _check_refusal(resp)
        for block in resp.content:
            if block.type == "web_search_tool_result" and isinstance(block.content, list):
                seen_urls += [r.url for r in block.content if getattr(r, "url", None)]
            elif block.type == "text":
                text += block.text
        if resp.stop_reason != "pause_turn":
            break
        messages = messages + [{"role": "assistant", "content": resp.content}]
    return _extract_json(text), seen_urls


def _extract_json(text: str):
    fenced = re.search(r"```(?:json)?\s*(.*?)```", text, re.S)
    candidate = fenced.group(1) if fenced else text
    start = min([i for i in (candidate.find("["), candidate.find("{")) if i >= 0], default=-1)
    if start < 0:
        raise RuntimeError("Research returned no JSON.")
    return json.JSONDecoder().raw_decode(candidate[start:])[0]
