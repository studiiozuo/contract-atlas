#!/usr/bin/env bash
# Rebuild the shareable Contract Atlas demo with a fresh snapshot of open SAM.gov solicitations.
#
#   SAM_GOV_API_KEY=... demo/refresh.sh            (or any value where a proxy injects the key)
#
# Uses SAM_PAGES SAM.gov requests (default 2, i.e. the 2,000 newest notices of the last 7 days)
# plus one USAspending request per industry code for the typical-award values (public, no key).
# Output: demo/out/index.html and demo/out/live.json, ready to publish together.
set -euo pipefail
cd "$(dirname "$0")"
: "${SAM_GOV_API_KEY:?Set SAM_GOV_API_KEY}"
PAGES="${SAM_PAGES:-2}"
mkdir -p out/raw
# Cloud sessions route HTTPS through a proxy with its own certificate authority.
[ -z "${NODE_EXTRA_CA_CERTS:-}" ] && [ -f /root/.ccr/ca-bundle.crt ] && export NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt
find out/raw -name 'page-*.json' -delete

from=$(date -u -d '7 days ago' +%m/%d/%Y)
to=$(date -u +%m/%d/%Y)
files=()
for ((p = 0; p < PAGES; p++)); do
  # SAM.gov's offset is a page number, not a record count.
  f="out/raw/page-$p.json"
  code=$(curl -sS -o "$f" -w '%{http_code}' -H "X-Api-Key: $SAM_GOV_API_KEY" \
    "https://api.sam.gov/opportunities/v2/search?postedFrom=$from&postedTo=$to&ptype=o,k&limit=1000&offset=$p")
  if [ "$code" != 200 ]; then echo "SAM.gov answered HTTP $code on page $p:" >&2; head -c 400 "$f" >&2; echo >&2; exit 1; fi
  files+=("$f")
  n=$(node -e "console.log((JSON.parse(require('fs').readFileSync('$f','utf8')).opportunitiesData||[]).length)")
  [ "$n" -lt 1000 ] && break
done

../node_modules/.bin/rolldown -c rolldown.config.mjs >/dev/null
NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 node out/snapshot.mjs out/live.json "${files[@]}"
node -e '
const fs = require("fs");
const t = fs.readFileSync("template.html", "utf8"), e = fs.readFileSync("out/engine.js", "utf8");
if (!t.includes("<script>/*ENGINE*/</script>")) throw new Error("template is missing the engine placeholder");
fs.writeFileSync("out/index.html", t.replace("<script>/*ENGINE*/</script>", () => "<script>" + e + "</script>"));
'
echo "Built demo/out/index.html and demo/out/live.json"
