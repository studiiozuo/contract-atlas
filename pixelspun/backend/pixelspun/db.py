"""SQLite persistence: connections, migrations, small helpers, event log."""
from __future__ import annotations

import json
import sqlite3
import threading
from contextlib import contextmanager
from typing import Any, Iterator

from . import config

_local = threading.local()
_write_lock = threading.RLock()


def connect() -> sqlite3.Connection:
    conn = getattr(_local, "conn", None)
    if conn is None or getattr(_local, "path", None) != str(config.DB_PATH):
        config.ensure_dirs()
        conn = sqlite3.connect(str(config.DB_PATH), timeout=30, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA busy_timeout=30000")
        _local.conn = conn
        _local.path = str(config.DB_PATH)
    return conn


def reset_connection() -> None:
    conn = getattr(_local, "conn", None)
    if conn is not None:
        conn.close()
    _local.conn = None


def migrate() -> list[str]:
    conn = connect()
    conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT DEFAULT (datetime('now')))")
    done = {r[0] for r in conn.execute("SELECT name FROM schema_migrations")}
    applied = []
    for f in sorted(config.MIGRATIONS_DIR.glob("*.sql")):
        if f.name in done:
            continue
        conn.executescript(f.read_text())
        conn.execute("INSERT INTO schema_migrations(name) VALUES (?)", (f.name,))
        conn.commit()
        applied.append(f.name)
    from .providers import registry  # seed provider rows
    registry.seed_providers()
    return applied


@contextmanager
def tx() -> Iterator[sqlite3.Connection]:
    conn = connect()
    with _write_lock:
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise


def q(sql: str, args: tuple | list = ()) -> list[dict]:
    return [dict(r) for r in connect().execute(sql, args).fetchall()]


def q1(sql: str, args: tuple | list = ()) -> dict | None:
    r = connect().execute(sql, args).fetchone()
    return dict(r) if r else None


def ex(sql: str, args: tuple | list = ()) -> int:
    with tx() as c:
        cur = c.execute(sql, args)
        return cur.lastrowid


def get_setting(key: str, default: Any = None) -> Any:
    r = q1("SELECT value FROM settings WHERE key=?", (key,))
    return json.loads(r["value"]) if r else default


def set_setting(key: str, value: Any) -> None:
    ex("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
       (key, json.dumps(value)))


def emit(project_id: int | None, type_: str, **data: Any) -> None:
    """Append a real backend event; the SSE endpoint streams these to the dashboard."""
    ex("INSERT INTO events(project_id,type,data) VALUES(?,?,?)", (project_id, type_, json.dumps(data, default=str)))


def log_error(project_id: int | None, source: str, message: str, detail: str = "") -> None:
    ex("INSERT INTO error_logs(project_id,source,message,detail) VALUES(?,?,?,?)",
       (project_id, source, message[:2000], detail[:20000]))
    emit(project_id, "error", source=source, message=message[:500])
