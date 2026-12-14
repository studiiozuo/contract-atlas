"""Runtime configuration from environment variables, optionally loaded from backend/.env (see .env.example)."""
from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    """Minimal .env reader (KEY=VALUE lines). Real environment variables always win."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_dotenv(BASE_DIR / ".env")
DATA_DIR = Path(os.getenv("IPR_DATA_DIR", BASE_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

# SQLite for the local MVP; set DATABASE_URL=postgresql+psycopg://... for production.
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DATA_DIR / 'ip_radar.db'}")

# Optional LLM. Without a key, generators fall back to clearly labelled templates.
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-opus-5-5")
ANTHROPIC_EFFORT = os.getenv("ANTHROPIC_EFFORT", "medium")
# USD per million tokens, used for the cost meter. Check current pricing before relying on it.
LLM_PRICE_IN = float(os.getenv("LLM_PRICE_IN_PER_MTOK", "4"))
LLM_PRICE_OUT = float(os.getenv("LLM_PRICE_OUT_PER_MTOK", "20"))

# Optional: YouTube Data API v3 key for the Trend Analyst. Without it, demand stays provisional.
YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "")
# Optional: Google Books API key (unauthenticated calls are heavily rate-limited).
GOOGLE_BOOKS_API_KEY = os.getenv("GOOGLE_BOOKS_API_KEY", "")

# Identify this client politely to public APIs (Wikimedia requires a contact in the User-Agent).
CONTACT = os.getenv("IPR_CONTACT", "")
USER_AGENT = f"PublicDomainIPRadar/0.1 (research tool{'; ' + CONTACT if CONTACT else ''})"

# Run the background worker inside the API process (set to 0 to run `python -m ipradar.agents` separately).
EMBEDDED_WORKER = os.getenv("IPR_EMBEDDED_WORKER", "1") == "1"
# Offline mode: connectors never touch the network (tests, demo laptops on a plane).
OFFLINE = os.getenv("IPR_OFFLINE", "0") == "1"

CORS_ORIGINS = os.getenv("IPR_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
