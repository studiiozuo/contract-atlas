"""Runtime configuration, read once from the environment.

Secrets are only ever read server-side. Nothing here is sent to the browser
except the booleans exposed by `integration_flags()`.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _float(name: str, default: float) -> float:
    try:
        return float(_env(name) or default)
    except ValueError:
        return default


def _int(name: str, default: int) -> int:
    try:
        return int(_env(name) or default)
    except ValueError:
        return default


@dataclass
class Settings:
    # Identity
    studio_name: str = field(default_factory=lambda: _env("STUDIO_NAME", "Animation Studio"))
    public_base_url: str = field(default_factory=lambda: _env("PUBLIC_BASE_URL", "http://localhost:8000").rstrip("/"))
    # CAN-SPAM requires a valid physical postal address in every commercial email.
    studio_postal_address: str = field(default_factory=lambda: _env("STUDIO_POSTAL_ADDRESS"))
    founder_email: str = field(default_factory=lambda: _env("FOUNDER_EMAIL"))

    # Access control
    founder_password: str = field(default_factory=lambda: _env("FOUNDER_PASSWORD"))
    assistant_password: str = field(default_factory=lambda: _env("ASSISTANT_PASSWORD"))
    auth_secret: str = field(default_factory=lambda: _env("AUTH_SECRET"))
    cron_secret: str = field(default_factory=lambda: _env("CRON_SECRET"))
    environment: str = field(default_factory=lambda: _env("STUDIO_ENV", "development"))

    # Storage
    supabase_url: str = field(default_factory=lambda: _env("SUPABASE_URL").rstrip("/"))
    supabase_service_key: str = field(default_factory=lambda: _env("SUPABASE_SERVICE_ROLE_KEY"))
    supabase_bucket: str = field(default_factory=lambda: _env("SUPABASE_STORAGE_BUCKET", "studio-assets"))
    local_db_path: str = field(default_factory=lambda: _env("LOCAL_DB_PATH", str(ROOT / "data" / "studio.sqlite3")))
    local_media_dir: str = field(default_factory=lambda: _env("LOCAL_MEDIA_DIR", str(ROOT / "data" / "media")))

    # Claude
    anthropic_api_key: str = field(default_factory=lambda: _env("ANTHROPIC_API_KEY"))
    anthropic_model: str = field(default_factory=lambda: _env("ANTHROPIC_MODEL", "claude-opus-5-5"))

    # Lead discovery
    google_places_api_key: str = field(default_factory=lambda: _env("GOOGLE_PLACES_API_KEY"))

    # WordPress / WooCommerce
    wp_base_url: str = field(default_factory=lambda: _env("WP_BASE_URL").rstrip("/"))
    wc_consumer_key: str = field(default_factory=lambda: _env("WC_CONSUMER_KEY"))
    wc_consumer_secret: str = field(default_factory=lambda: _env("WC_CONSUMER_SECRET"))
    wc_webhook_secret: str = field(default_factory=lambda: _env("WC_WEBHOOK_SECRET"))
    # Shared secret the WordPress plugin uses to call the public API.
    wp_plugin_secret: str = field(default_factory=lambda: _env("WP_PLUGIN_SECRET"))

    # Email (Gmail API, OAuth refresh-token flow)
    gmail_client_id: str = field(default_factory=lambda: _env("GMAIL_CLIENT_ID"))
    gmail_client_secret: str = field(default_factory=lambda: _env("GMAIL_CLIENT_SECRET"))
    gmail_refresh_token: str = field(default_factory=lambda: _env("GMAIL_REFRESH_TOKEN"))
    gmail_sender: str = field(default_factory=lambda: _env("GMAIL_SENDER"))

    # Production services
    elevenlabs_api_key: str = field(default_factory=lambda: _env("ELEVENLABS_API_KEY"))
    ffmpeg_bin: str = field(default_factory=lambda: _env("FFMPEG_BIN", "ffmpeg"))
    ffprobe_bin: str = field(default_factory=lambda: _env("FFPROBE_BIN", "ffprobe"))

    # Budgets (defaults; live values are editable in the dashboard and stored in studio_settings)
    monthly_operating_budget_usd: float = field(default_factory=lambda: _float("MONTHLY_OPERATING_BUDGET_USD", 100.0))
    outbound_http_timeout: float = field(default_factory=lambda: _float("OUTBOUND_HTTP_TIMEOUT", 20.0))
    max_retries: int = field(default_factory=lambda: _int("MAX_RETRIES", 2))

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def use_supabase(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_key)

    def integration_flags(self) -> dict[str, bool]:
        return {
            "claude": bool(self.anthropic_api_key),
            "supabase": self.use_supabase,
            "google_places": bool(self.google_places_api_key),
            "woocommerce": bool(self.wp_base_url and self.wc_consumer_key and self.wc_consumer_secret),
            "woocommerce_webhook": bool(self.wc_webhook_secret),
            "gmail": bool(self.gmail_client_id and self.gmail_client_secret and self.gmail_refresh_token),
            "elevenlabs": bool(self.elevenlabs_api_key),
            "postal_address": bool(self.studio_postal_address),
        }

    def validate_for_production(self) -> list[str]:
        """Return a list of blocking problems. The app refuses to start in production if any exist."""
        problems = []
        if not self.founder_password or len(self.founder_password) < 12:
            problems.append("FOUNDER_PASSWORD must be set (12+ characters).")
        if not self.auth_secret or len(self.auth_secret) < 32:
            problems.append("AUTH_SECRET must be set (32+ random characters).")
        if not self.cron_secret:
            problems.append("CRON_SECRET must be set.")
        if not self.use_supabase:
            problems.append("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.")
        if not self.public_base_url.startswith("https://"):
            problems.append("PUBLIC_BASE_URL must be https:// in production.")
        return problems


settings = Settings()


def reload_settings() -> Settings:
    """Re-read the environment (used by tests)."""
    global settings
    settings = Settings()
    return settings


def get_settings() -> Settings:
    return settings
