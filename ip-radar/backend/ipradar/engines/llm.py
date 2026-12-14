"""Optional Claude integration. Every call returns token usage so agents can meter cost and the
orchestrator can enforce the monthly budget. Without credentials, `available()` is False and callers
use template generators instead (and say so in their output)."""
from __future__ import annotations

import os
from typing import Optional, Type, TypeVar

from pydantic import BaseModel

from ..config import ANTHROPIC_EFFORT, ANTHROPIC_MODEL, LLM_PRICE_IN, LLM_PRICE_OUT

T = TypeVar("T", bound=BaseModel)

SYSTEM = (
    "You are a development executive at an animation studio that adapts PUBLIC DOMAIN source material into original "
    "short-form animated franchises. Rules: adapt only from the public-domain source text described; never reproduce "
    "elements that originate in protected later adaptations (films, musicals, modern translations, studio character "
    "designs) — the user message lists known ones; create new, ownable names, designs and story additions; keep every "
    "episode playable in about 90 seconds of vertical 9:16 video. Write vividly and specifically.")


class LLMUnavailable(Exception):
    pass


def available() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY") or os.getenv("ANTHROPIC_AUTH_TOKEN"))


def generate(output_model: Type[T], prompt: str, max_tokens: int = 16000) -> tuple[T, dict]:
    """Structured generation. Returns (parsed_model, usage dict with tokens + cost)."""
    if not available():
        raise LLMUnavailable("No ANTHROPIC_API_KEY configured")
    import anthropic

    client = anthropic.Anthropic()
    try:
        resp = client.beta.messages.parse(
            model=ANTHROPIC_MODEL,
            max_tokens=max_tokens,
            system=SYSTEM,
            messages=[{"role": "user", "content": prompt}],
            output_format=output_model,
            output_config={"effort": ANTHROPIC_EFFORT},
            # Server-side refusal fallback: a policy decline is retried on the model's default fallback.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    except anthropic.RateLimitError as e:
        raise LLMUnavailable(f"Rate limited after retries: {e.message}") from e
    except anthropic.AuthenticationError as e:
        raise LLMUnavailable("Anthropic credentials rejected") from e
    except anthropic.APIStatusError as e:
        raise LLMUnavailable(f"Anthropic API error {e.status_code}: {e.message}") from e
    except anthropic.APIConnectionError as e:
        raise LLMUnavailable("Cannot reach the Anthropic API") from e
    if resp.stop_reason == "refusal":
        raise LLMUnavailable("Model declined this request")
    if resp.stop_reason == "max_tokens" or resp.parsed_output is None:
        raise LLMUnavailable("Output truncated or unparsable; try a smaller request")
    u = resp.usage
    usage = {"model": resp.model, "tokens_in": u.input_tokens, "tokens_out": u.output_tokens,
             "cost_usd": round(u.input_tokens / 1e6 * LLM_PRICE_IN + u.output_tokens / 1e6 * LLM_PRICE_OUT, 4)}
    return resp.parsed_output, usage


def estimate_cost(tokens_in: int, tokens_out: int) -> float:
    return round(tokens_in / 1e6 * LLM_PRICE_IN + tokens_out / 1e6 * LLM_PRICE_OUT, 4)
