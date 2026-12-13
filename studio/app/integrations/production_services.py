"""Generation services: ElevenLabs (API), Higgsfield and OpenArt (manual workflows).

Higgsfield is reachable from Claude Code through its MCP server, but not from this
server process; OpenArt has no connected integration. For both, the app prepares an
exact generation job (prompt, model, duration, cost estimate), gates it behind founder
approval, and the founder (or Claude Code acting for them) runs it and registers the
result with POST /api/renders/{id}/result. Nothing is marked as generated until a real
result URL is registered.
"""
from __future__ import annotations

import httpx

from ..config import get_settings
from ..db import get_setting

ELEVEN_TTS = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"


# Editable in Settings → Production rates. Defaults are deliberately conservative
# placeholders that the founder must confirm against their own plan before relying on them.
DEFAULT_RATES = {
    "higgsfield_usd_per_credit": None,       # set from your Higgsfield plan (credits are bought in packs)
    "higgsfield_credits_per_video_second": None,
    "higgsfield_credits_per_image": None,
    "openart_usd_per_image": None,
    "elevenlabs_usd_per_1k_chars": None,     # from your ElevenLabs plan
    "render_attempt_allowance": 2.0,         # expect up to 2 attempts per approved scene when budgeting
}


def rates() -> dict:
    stored = get_setting("production_rates", {}) or {}
    return {**DEFAULT_RATES, **stored}


class RatesMissing(RuntimeError):
    pass


def estimate_scene_cost(provider: str, seconds: float, kind: str = "video") -> float:
    r = rates()
    if provider == "higgsfield":
        usd = r["higgsfield_usd_per_credit"]
        per = r["higgsfield_credits_per_video_second"] if kind == "video" else r["higgsfield_credits_per_image"]
        if usd is None or per is None:
            raise RatesMissing("Set Higgsfield credit rates in Settings → Production rates before estimating.")
        credits = per * (seconds if kind == "video" else 1)
        return round(credits * usd, 2)
    if provider == "openart":
        if r["openart_usd_per_image"] is None:
            raise RatesMissing("Set the OpenArt per-image rate in Settings → Production rates.")
        return round(r["openart_usd_per_image"], 2)
    raise ValueError(f"unknown provider {provider}")


def estimate_voice_cost(chars: int) -> float:
    r = rates()["elevenlabs_usd_per_1k_chars"]
    if r is None:
        raise RatesMissing("Set the ElevenLabs per-1,000-character rate in Settings → Production rates.")
    return round(chars / 1000 * r, 2)


def elevenlabs_available() -> bool:
    return bool(get_settings().elevenlabs_api_key)


def elevenlabs_tts(text: str, voice_id: str, out_path: str, model_id: str = "eleven_multilingual_v2") -> str:
    s = get_settings()
    if not elevenlabs_available():
        raise RuntimeError("ELEVENLABS_API_KEY is not configured.")
    with httpx.Client(timeout=120) as c:
        r = c.post(ELEVEN_TTS.format(voice_id=voice_id),
                   headers={"xi-api-key": s.elevenlabs_api_key, "Accept": "audio/mpeg"},
                   json={"text": text, "model_id": model_id})
        if r.status_code >= 400:
            raise RuntimeError(f"ElevenLabs TTS failed: {r.status_code} {r.text[:200]}")
        with open(out_path, "wb") as f:
            f.write(r.content)
    return out_path
