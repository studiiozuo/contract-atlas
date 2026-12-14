#!/usr/bin/env bash
# Start the API (with the embedded agent worker) on :8000. Loads the seed snapshot into an empty database first.
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install -q -r requirements.txt
fi
.venv/bin/python -m ipradar.seed load || true
exec .venv/bin/uvicorn ipradar.api:app --host 127.0.0.1 --port "${PORT:-8000}"
