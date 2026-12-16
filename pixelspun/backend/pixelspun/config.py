"""Runtime configuration, read from environment variables (see .env.example)."""
from __future__ import annotations

import os
import secrets
from pathlib import Path


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default)


DATA_DIR = Path(_env("PIXELSPUN_DATA", str(Path.home() / "pixelspun-data"))).resolve()
DB_PATH = DATA_DIR / "pixelspun.db"
MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"

# Shared secret used by the WordPress plugin (server-to-server). Never sent to browsers.
API_TOKEN = _env("PIXELSPUN_API_TOKEN")
# Key for HMAC-signed media/SSE URLs and for encrypting stored OAuth credentials.
SECRET_KEY = _env("PIXELSPUN_SECRET_KEY")
# Public URL of this backend as seen by the browser (signed media + SSE links).
PUBLIC_BASE_URL = _env("PIXELSPUN_PUBLIC_URL", "http://127.0.0.1:8787").rstrip("/")
# Comma separated origins allowed to call the browser-facing endpoints (media, SSE).
CORS_ORIGINS = [o.strip() for o in _env("PIXELSPUN_CORS_ORIGINS", "*").split(",") if o.strip()]

WHISPER_MODEL = _env("PIXELSPUN_WHISPER_MODEL", "base")
FPS = int(_env("PIXELSPUN_FPS", "30"))
GEN_CONCURRENCY = int(_env("PIXELSPUN_GEN_CONCURRENCY", "2"))
# Optional free self-hosted ComfyUI endpoint (GPU worker), e.g. http://gpu-box:8188
COMFYUI_URL = _env("PIXELSPUN_COMFYUI_URL")
# Optional Hugging Face token (free tier). Disabled by default — see providers/huggingface.py
HF_TOKEN = _env("HF_TOKEN")
# Set to "1" in tests to avoid network generation and use the offline procedural provider.
OFFLINE = _env("PIXELSPUN_OFFLINE") == "1"

FONT_DISPLAY = _env("PIXELSPUN_FONT", "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf")
FONT_BODY = _env("PIXELSPUN_FONT_BODY", "/usr/share/fonts/opentype/inter/Inter-Medium.otf")


def ensure_dirs() -> None:
    for sub in ("songs", "assets", "renders", "packages", "uploads", "analysis"):
        (DATA_DIR / sub).mkdir(parents=True, exist_ok=True)


def secret_key() -> bytes:
    """Return SECRET_KEY, generating and persisting one on first run if unset."""
    global SECRET_KEY
    if SECRET_KEY:
        return SECRET_KEY.encode()
    ensure_dirs()
    keyfile = DATA_DIR / ".secret_key"
    if not keyfile.exists():
        keyfile.write_text(secrets.token_urlsafe(48))
        keyfile.chmod(0o600)
    SECRET_KEY = keyfile.read_text().strip()
    return SECRET_KEY.encode()
