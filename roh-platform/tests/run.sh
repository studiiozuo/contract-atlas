#!/usr/bin/env bash
# Run every ROH test suite. Usage: tests/run.sh /path/to/wordpress
# Integration suites need a WordPress install with the ROH plugins active; they clean up after themselves,
# but run them on staging/local only, never production.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WP="${1:-}"
fail=0
for f in "$ROOT"/tests/php/*/test-*.php; do
  echo "== ${f#$ROOT/}"
  if grep -q "wp-load.php" "$f"; then
    [ -z "$WP" ] && { echo "   skipped (needs WordPress path argument)"; continue; }
    php "$f" "$WP" || fail=1
  else
    php "$f" || fail=1
  fi
done
echo "== integrations/higgsfield (node --test)"
(cd "$ROOT/integrations/higgsfield" && node --test 2>&1 | tail -8) || fail=1
echo "== php -l"
find "$ROOT/wordpress" "$ROOT/integrations" -name '*.php' -not -path '*/node_modules/*' -print0 | xargs -0 -n1 php -l | grep -v "^No syntax errors" && fail=1
exit $fail
