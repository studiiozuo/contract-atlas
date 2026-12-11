#!/usr/bin/env bash
# Spins up a throwaway Postgres 16 cluster, applies the migrations (twice — they must be
# idempotent), checks schema ↔ code parity and RLS isolation, then runs the integration suite
# against Postgres. Requires Postgres binaries (PG_BIN, default /usr/lib/postgresql/16/bin).
set -euo pipefail
cd "$(dirname "$0")/.."
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d)"; PORT="${PG_PORT:-55432}"
RUNAS=""; if [ "$(id -u)" = "0" ]; then RUNAS="runuser -u postgres --"; chown -R postgres "$DIR"; fi
cleanup() { $RUNAS "$PG_BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
$RUNAS "$PG_BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
$RUNAS "$PG_BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null
URL="postgresql://postgres@127.0.0.1:$PORT/postgres"
PGOPTIONS="-c client_min_messages=warning" psql -q -v ON_ERROR_STOP=1 "$URL" -f tests/db/setup.sql >/dev/null
for pass in 1 2; do
  for f in supabase/migrations/*.sql; do PGOPTIONS="-c client_min_messages=warning" psql -q -v ON_ERROR_STOP=1 "$URL" -f "$f" >/dev/null; done
done
echo "migrations applied (idempotent x2)"
DATABASE_URL="$URL" DATABASE_SSL=false npx vitest run tests/db tests/integration
