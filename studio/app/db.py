"""Storage.

One narrow interface (insert / update / get / list / delete), two backends:

* SupabaseStore — production. Talks to PostgREST with the service-role key,
  server-side only. Schema: supabase/migrations/0001_studio.sql.
* SqliteStore   — local development and tests. Rows are stored as JSON.

Every table name is prefixed `studio_` so the studio can share a Supabase
project with other apps without colliding.
"""
from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

import httpx

from .config import get_settings

TABLES = [
    "studio_settings", "studio_packages", "studio_upgrades", "studio_prospects",
    "studio_concepts", "studio_outreach", "studio_suppression", "studio_inquiries",
    "studio_proposals", "studio_orders", "studio_projects", "studio_documents",
    "studio_assets", "studio_renders", "studio_revisions", "studio_approvals",
    "studio_agent_runs", "studio_ledger", "studio_audit",
]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


class StoreError(RuntimeError):
    pass


def _matches(row: dict, where: dict | None) -> bool:
    if not where:
        return True
    for k, v in where.items():
        val = row.get(k)
        if isinstance(v, (list, tuple, set)):
            if val not in v:
                return False
        elif val != v:
            return False
    return True


class SqliteStore:
    def __init__(self, path: str):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._lock = threading.Lock()
        with self._lock:
            for t in TABLES:
                self._conn.execute(
                    f"CREATE TABLE IF NOT EXISTS {t} (id TEXT PRIMARY KEY, created_at TEXT, data TEXT NOT NULL)"
                )
            self._conn.commit()

    def _check(self, table: str) -> None:
        if table not in TABLES:
            raise StoreError(f"unknown table {table}")

    def insert(self, table: str, row: dict) -> dict:
        self._check(table)
        row = dict(row)
        row.setdefault("id", new_id())
        row.setdefault("created_at", now_iso())
        row["updated_at"] = now_iso()
        with self._lock:
            try:
                self._conn.execute(
                    f"INSERT INTO {table} (id, created_at, data) VALUES (?, ?, ?)",
                    (row["id"], row["created_at"], json.dumps(row, default=str)),
                )
                self._conn.commit()
            except sqlite3.IntegrityError as e:
                raise StoreError(f"duplicate id in {table}") from e
        return row

    def get(self, table: str, id: str) -> dict | None:
        self._check(table)
        with self._lock:
            cur = self._conn.execute(f"SELECT data FROM {table} WHERE id = ?", (id,))
            r = cur.fetchone()
        return json.loads(r[0]) if r else None

    def update(self, table: str, id: str, patch: dict) -> dict:
        row = self.get(table, id)
        if row is None:
            raise StoreError(f"{table}/{id} not found")
        row.update(patch)
        row["updated_at"] = now_iso()
        with self._lock:
            self._conn.execute(f"UPDATE {table} SET data = ? WHERE id = ?", (json.dumps(row, default=str), id))
            self._conn.commit()
        return row

    def delete(self, table: str, id: str) -> None:
        self._check(table)
        with self._lock:
            self._conn.execute(f"DELETE FROM {table} WHERE id = ?", (id,))
            self._conn.commit()

    def list(self, table: str, where: dict | None = None, order: str = "created_at",
             desc: bool = True, limit: int | None = None) -> list[dict]:
        self._check(table)
        with self._lock:
            rows = [json.loads(r[0]) for r in self._conn.execute(f"SELECT data FROM {table}")]
        rows = [r for r in rows if _matches(r, where)]
        present = sorted((r for r in rows if r.get(order) is not None), key=lambda r: r[order], reverse=desc)
        rows = present + [r for r in rows if r.get(order) is None]  # nulls last, like PostgREST
        return rows[:limit] if limit else rows


class SupabaseStore:
    """Document tables in Postgres: (id, created_at, updated_at, data jsonb) with generated
    columns for the fields used in filters and reports (see the migration). Filters use
    PostgREST JSON operators; updates go through the atomic `studio_patch` RPC."""

    def __init__(self, url: str, key: str, timeout: float = 20.0):
        self.base = f"{url}/rest/v1"
        self.client = httpx.Client(timeout=timeout, headers={
            "apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json",
            "Prefer": "return=representation"})

    @staticmethod
    def _filters(where: dict | None) -> list[tuple[str, str]]:
        params: list[tuple[str, str]] = []
        for k, v in (where or {}).items():
            col = f"data->>{k}"
            if v is None:
                params.append((col, "is.null"))
            elif isinstance(v, bool):
                params.append((col, f"eq.{str(v).lower()}"))
            elif isinstance(v, (list, tuple, set)):
                inner = ",".join('"%s"' % str(x).replace('"', '\\"') for x in v)
                params.append((col, f"in.({inner})"))
            else:
                params.append((col, f"eq.{v}"))
        return params

    def _raise(self, r: httpx.Response, what: str) -> None:
        if r.status_code >= 400:
            raise StoreError(f"Supabase {what} failed: {r.status_code} {r.text[:300]}")

    def insert(self, table: str, row: dict) -> dict:
        row = dict(row)
        row.setdefault("id", new_id())
        row.setdefault("created_at", now_iso())
        row["updated_at"] = now_iso()
        r = self.client.post(f"{self.base}/{table}", params={"select": "data"},
                             content=json.dumps({"id": row["id"], "data": row}, default=str))
        if r.status_code == 409:
            raise StoreError(f"duplicate id in {table}")
        self._raise(r, f"insert {table}")
        return r.json()[0]["data"]

    def get(self, table: str, id: str) -> dict | None:
        r = self.client.get(f"{self.base}/{table}", params={"id": f"eq.{id}", "select": "data"})
        self._raise(r, f"get {table}")
        data = r.json()
        return data[0]["data"] if data else None

    def update(self, table: str, id: str, patch: dict) -> dict:
        patch = {**patch, "updated_at": now_iso()}
        r = self.client.post(f"{self.base}/rpc/studio_patch",
                             content=json.dumps({"t": table, "rid": id, "patch": patch}, default=str))
        self._raise(r, f"update {table}")
        data = r.json()
        if not data:
            raise StoreError(f"{table}/{id} not found")
        return data

    def delete(self, table: str, id: str) -> None:
        r = self.client.delete(f"{self.base}/{table}", params={"id": f"eq.{id}"})
        self._raise(r, f"delete {table}")

    def list(self, table: str, where: dict | None = None, order: str = "created_at",
             desc: bool = True, limit: int | None = None) -> list[dict]:
        params = [("select", "data"), *self._filters(where),
                  ("order", f"data->{order}.{'desc' if desc else 'asc'}.nullslast")]
        if limit:
            params.append(("limit", str(limit)))
        r = self.client.get(f"{self.base}/{table}", params=params)
        self._raise(r, f"list {table}")
        return [x["data"] for x in r.json()]


_store: SqliteStore | SupabaseStore | None = None


def get_store() -> SqliteStore | SupabaseStore:
    global _store
    if _store is None:
        s = get_settings()
        if s.use_supabase:
            _store = SupabaseStore(s.supabase_url, s.supabase_service_key, s.outbound_http_timeout)
        else:
            _store = SqliteStore(s.local_db_path)
    return _store


def set_store(store) -> None:
    """Swap the backend (tests)."""
    global _store
    _store = store


def first(rows: Iterable[dict]) -> dict | None:
    for r in rows:
        return r
    return None


def get_setting(key: str, default: Any = None) -> Any:
    row = get_store().get("studio_settings", key)
    return row["value"] if row else default


def put_setting(key: str, value: Any) -> None:
    store = get_store()
    if store.get("studio_settings", key):
        store.update("studio_settings", key, {"value": value})
    else:
        store.insert("studio_settings", {"id": key, "value": value})
