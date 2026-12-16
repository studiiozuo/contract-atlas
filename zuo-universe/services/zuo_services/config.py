"""Settings for the optional FastAPI service, read from the environment only.

Nothing secret is ever written to the repository; see ../.env.example.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _list(v: str) -> list[str]:
    return [x.strip() for x in v.split(",") if x.strip()]


@dataclass(frozen=True)
class Settings:
    api_token: str = ""                     # ZUO_API_TOKEN: bearer token for private endpoints
    allowed_origins: list[str] = field(default_factory=list)  # ZUO_ALLOWED_ORIGINS
    data_dir: Path = Path("./var")          # ZUO_DATA_DIR: analytics JSONL lives here
    rate_limit: int = 30                    # ZUO_RATE_LIMIT: events per window per client
    rate_window: int = 60                   # ZUO_RATE_WINDOW: seconds
    hash_salt: str = ""                     # ZUO_HASH_SALT: salts client hashes (never stored raw)
    environments: list[str] = field(default_factory=lambda: [
        "home", "studio", "lab", "agency", "gallery", "ventures", "capabilities",
        "command", "timeline", "nextbuild", "resume"])

    @classmethod
    def from_env(cls) -> "Settings":
        e = os.environ
        return cls(
            api_token=e.get("ZUO_API_TOKEN", ""),
            allowed_origins=_list(e.get("ZUO_ALLOWED_ORIGINS", "")),
            data_dir=Path(e.get("ZUO_DATA_DIR", "./var")),
            rate_limit=int(e.get("ZUO_RATE_LIMIT", "30")),
            rate_window=int(e.get("ZUO_RATE_WINDOW", "60")),
            hash_salt=e.get("ZUO_HASH_SALT", ""),
        )
