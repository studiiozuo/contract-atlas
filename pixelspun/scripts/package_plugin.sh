#!/usr/bin/env bash
# Build an installable WordPress plugin zip.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$HERE/dist"
cd "$HERE/wordpress-plugin" && rm -f "$HERE/dist/pixelspun-command-center.zip"
zip -qr "$HERE/dist/pixelspun-command-center.zip" pixelspun-command-center
echo "$HERE/dist/pixelspun-command-center.zip"
