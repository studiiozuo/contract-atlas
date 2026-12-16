#!/usr/bin/env bash
# Build the frontend, regenerate data/models, validate, and package an installable theme ZIP.
#   scripts/package-theme.sh            -> dist-zip/zuo-universe-<version>.zip
# Source (frontend/src, services, tests, docs) is never included in the ZIP.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
THEME="$ROOT/theme/zuo-universe"
VERSION="$(sed -n 's/^Version: *//p' "$THEME/style.css" | head -1)"
PY="${PYTHON:-python3}"

echo "==> Python: validate content, regenerate workflows + models + manifest"
( cd "$ROOT/services"
  "$PY" -m zuo_services.validation --quiet "$THEME/data/seed.json"
  "$PY" -m zuo_services.workflow --seed "$THEME/data/seed.json" --out "$THEME/data/workflows.json"
  "$PY" -m zuo_services.procedural --out "$THEME/assets/models" )

echo "==> Frontend: typecheck, unit tests, build"
( cd "$ROOT/frontend"
  [ -d node_modules ] || npm ci
  npm run --silent build
  npm test --silent )

( cd "$ROOT/services" && "$PY" -m zuo_services.manifest "$THEME/assets" --out "$THEME/data/asset-manifest.json" )

echo "==> PHP lint"
find "$THEME" -name '*.php' -print0 | xargs -0 -n1 php -l >/dev/null

echo "==> Package"
mkdir -p "$ROOT/dist-zip"
OUT="$ROOT/dist-zip/zuo-universe-$VERSION.zip"
rm -f "$OUT"
( cd "$ROOT/theme" && zip -qr "$OUT" zuo-universe \
    -x '*/.DS_Store' -x '*/node_modules/*' -x '*.map' -x '*/.git*' )
( cd "$ROOT/dist-zip" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256" )
echo "Wrote $OUT ($(du -h "$OUT" | cut -f1))"
