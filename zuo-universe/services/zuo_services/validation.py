"""Validate content before it reaches WordPress (seed.json or a WordPress export).

Checks structure, choice values, references between records, score ranges,
URL safety, verified-date rules and accidental secrets. Exit code 1 on errors.

    python -m zuo_services.validation ../theme/zuo-universe/data/seed.json
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, Field, ValidationError, field_validator

TYPES = {"zuo_project", "zuo_series", "zuo_episode", "zuo_case_study", "zuo_venture", "zuo_agent",
         "zuo_skill", "zuo_character", "zuo_merch", "zuo_timeline", "zuo_testimonial"}

# Mirrors zuo_choices() in theme/zuo-universe/inc/content-model.php.
CHOICES: dict[str, set[str]] = {
    "status": {"completed", "in-progress", "concept", "pending"},
    "category": {"research", "creative", "development", "marketing", "leadgen", "qa", "analytics", "deployment", "orchestration"},
    "reality": {"working", "prototype", "simulated"},
    "model": {"trading-card", "duffel-bag", "vinyl-record", "custom"},
    "environment": {"studio", "lab", "agency", "gallery", "ventures", "capabilities"},
}

SECRET_PATTERNS = [
    re.compile(r"sk-[A-Za-z0-9_-]{20,}"),            # OpenAI / Anthropic style keys
    re.compile(r"AKIA[0-9A-Z]{16}"),                  # AWS access key id
    re.compile(r"gh[pousr]_[A-Za-z0-9]{30,}"),        # GitHub tokens
    re.compile(r"xox[abpr]-[A-Za-z0-9-]{10,}"),       # Slack tokens
    re.compile(r"eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}"),  # JWTs
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"(?i)(password|passwd|secret|api[_-]?key)\s*[:=]\s*['\"]?[^\s'\"]{6,}"),
]
URL_FIELDS = {"url", "evidence_link", "video_url", "model_url", "repo_url", "live_url"}


class Item(BaseModel):
    type: str
    slug: str = Field(pattern=r"^[a-z0-9][a-z0-9-]*$", max_length=200)
    title: str = Field(min_length=1, max_length=200)
    excerpt: str = ""
    content: str = ""
    fields: dict[str, Any] = {}

    @field_validator("type")
    @classmethod
    def known_type(cls, v: str) -> str:
        if v not in TYPES:
            raise ValueError(f"unknown post type {v!r}")
        return v


class Seed(BaseModel):
    version: int | str = 1
    note: str = ""
    items: list[Item]


class Issue(BaseModel):
    level: Literal["error", "warning"]
    where: str
    message: str


def scan_secrets(text: str) -> list[str]:
    return [p.pattern for p in SECRET_PATTERNS if p.search(text)]


def validate(data: dict[str, Any]) -> list[Issue]:
    issues: list[Issue] = []
    try:
        seed = Seed.model_validate(data)
    except ValidationError as e:
        return [Issue(level="error", where=".".join(map(str, err["loc"])), message=err["msg"]) for err in e.errors()]

    seen: set[tuple[str, str]] = set()
    agents = {i.slug for i in seed.items if i.type == "zuo_agent"}
    for it in seed.items:
        where = f"{it.type}/{it.slug}"
        if (it.type, it.slug) in seen:
            issues.append(Issue(level="error", where=where, message="duplicate slug"))
        seen.add((it.type, it.slug))
        blob = json.dumps(it.model_dump(), ensure_ascii=False)
        for pat in scan_secrets(blob):
            issues.append(Issue(level="error", where=where, message=f"possible secret matches /{pat}/"))
        f = it.fields
        for key, allowed in CHOICES.items():
            if key in f and f[key] not in ("", None) and f[key] not in allowed:
                if not (key == "category" and it.type != "zuo_agent"):
                    issues.append(Issue(level="error", where=where, message=f"{key}={f[key]!r} not in {sorted(allowed)}"))
        for key in URL_FIELDS & f.keys():
            v = str(f[key] or "")
            if v and not re.match(r"^(https://|/(?!/))[^\s<>\"']*$", v):
                issues.append(Issue(level="error", where=where, message=f"{key} must be an https URL or a site path"))
        if it.type == "zuo_skill":
            score = f.get("score")
            if not isinstance(score, (int, float)) or not 0 <= score <= 100:
                issues.append(Issue(level="error", where=where, message="score must be 0-100"))
        if it.type == "zuo_agent":
            for target in filter(None, (t.strip() for t in str(f.get("connects_to", "")).split(","))):
                if target not in agents:
                    issues.append(Issue(level="error", where=where, message=f"connects_to unknown agent {target!r}"))
            if f.get("reality") == "working" and not f.get("system"):
                issues.append(Issue(level="warning", where=where, message="working agent without a system name"))
        if it.type == "zuo_timeline" and str(f.get("verified", "0")) in ("1", "True", "true"):
            if not re.search(r"\b(19|20)\d{2}\b", str(f.get("era", ""))):
                issues.append(Issue(level="error", where=where, message="verified entry needs a dated era"))
        if it.type in ("zuo_venture", "zuo_series", "zuo_case_study") and str(f.get("needs_material", "0")) in ("1", "True", "true"):
            issues.append(Issue(level="warning", where=where, message="awaiting founder material"))
    return issues


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("file", type=Path)
    ap.add_argument("--quiet", action="store_true", help="hide warnings")
    a = ap.parse_args(argv)
    issues = validate(json.loads(a.file.read_text(encoding="utf-8")))
    errors = [i for i in issues if i.level == "error"]
    for i in issues:
        if i.level == "error" or not a.quiet:
            print(f"{i.level.upper():7} {i.where}: {i.message}")
    print(f"{len(errors)} error(s), {len(issues) - len(errors)} warning(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
