"""Provider adapter interface."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path


class ProviderUnavailable(Exception):
    """Provider can't serve right now (offline, rate-limited, quota exhausted)."""


class PaymentRequired(Exception):
    """Provider signalled the request would need payment/credits. Never retried on that provider."""


@dataclass
class ImageRequest:
    prompt: str
    negative: str
    width: int
    height: int
    seed: int
    out_path: Path
    reference_paths: list[Path] = field(default_factory=list)
    palette: list[str] = field(default_factory=list)


@dataclass
class ProviderInfo:
    id: str
    name: str
    kind: str                  # image | video | procedural
    models: str
    license: str
    hardware: str
    cost_per_request_usd: float = 0.0
    daily_limit: int | None = None
    priority: int = 50
    enabled_default: bool = True
    callable_from_worker: bool = True
    native_ai: bool = True


class Provider:
    info: ProviderInfo

    def health(self) -> tuple[str, str]:
        """Return (status, detail). status: available | unavailable | needs_auth | not_eligible."""
        raise NotImplementedError

    def requires_payment(self, req: ImageRequest) -> bool:
        return self.info.cost_per_request_usd > 0

    def generate_image(self, req: ImageRequest) -> dict:
        raise NotImplementedError
