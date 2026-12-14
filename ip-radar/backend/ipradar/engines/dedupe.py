"""Deduplication: one Story per (author, work); every catalog record becomes an Edition of it."""
from __future__ import annotations

import re
import unicodedata

_NOISE = re.compile(
    r"\b(complete|unabridged|abridged|illustrated|annotated|a novel|a romance|a tale|volume \w+|vol\.? \w+|"
    r"part \w+|book \w+|edition|in \w+ volumes?)\b")


def norm_text(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9 ]", " ", s)


def title_key(title: str) -> str:
    t = re.split(r"[;:\n]|\bor,|\(", title or "", maxsplit=1)[0]
    t = norm_text(t)
    t = _NOISE.sub(" ", t)
    t = re.sub(r"^(the|a|an) ", "", t.strip())
    return re.sub(r"\s+", " ", t).strip()


def author_key(name: str | None) -> str:
    if not name:
        return "anonymous"
    n = norm_text(name)
    surname = n.split(" ")[0] if "," in (name or "") else n.split(" ")[-1]
    return surname.strip() or "anonymous"


def dedupe_key(title: str, author_name: str | None) -> str:
    return f"{author_key(author_name)}|{title_key(title)}"
